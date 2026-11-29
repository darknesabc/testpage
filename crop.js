// =====================================================================
// 문항 자르기 (crop.js) — 관리 페이지에 붙이는 별도 파일. admin.js 는 고치지 않음.
// - index.html 에서 admin.js 다음 줄에 <script src="crop.js"></script>
// - 머리글에 [✂️ 문항 자르기] 버튼이 생김 → 시험 · 과목 고르기 → PDF/이미지 올리기
//   → 네모 드래그(번호 자동 증가) → 저장 (저장소 exam-images + 표 mock_question_crop)
// - 편의: 공개 PDF는 글자층에서 문항 번호를 찾아 네모 자동, 스캔본은 [지난 시험 배치 얹기]
// - 지문: [지문] 모드에서 "1~3번 지문"처럼 문항 범위와 함께 한 번만 저장 (표 mock_passage_crop)
// - 필요한 SQL: work_step34.sql(저장소) → work_step35.sql(문항 표) → work_step36.sql(지문 표)
// =====================================================================
(function () {
    const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    const PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    const BUCKET = 'exam-images', TABLE = 'mock_question_crop', PTABLE = 'mock_passage_crop';
    const RENDER_W = 1600;   // 쪽을 그릴 때 가로 픽셀 (자르기 선명도)
    const MAX_W = 900;       // 저장 이미지 최대 가로 (용량 절약)
    const SUBJECTS = ['국어', '화법과작문', '언어와매체', '수학', '수학1', '수학2', '미적분', '확률과통계', '기하', '영어', '한국사',
        '생활과윤리', '윤리와사상', '한국지리', '세계지리', '동아시아사', '세계사', '경제', '정치와법', '사회문화',
        '물리학1', '화학1', '생명과학1', '지구과학1', '물리학2', '화학2', '생명과학2', '지구과학2'];

    const db = () => window.__qcDb || _supabase; // 미리보기에서는 가짜 DB
    const sk = (s) => (window.__subjKey ? window.__subjKey(s) : String(s || '').trim());
    const examType = (l) => { try { return getExamType(String(l || '')); } catch (e) { return '기타'; } };
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const $ = (id) => document.getElementById(id);
    const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
    const r4 = (v) => Math.round(v * 10000) / 10000;
    const isP = (b) => b && b.kind === 'p';
    const ord = (b) => isP(b) ? b.from - 0.5 : b.n;
    const lab = (b) => isP(b) ? `[${b.from}~${b.to}]` : String(b.n);
    const pkey = (f, t) => `p${f}-${t}`;
    const sortBoxes = () => S.boxes.sort((a, b) => ord(a) - ord(b));

    // ── 상태 ──
    const S = {
        src: null,        // { name, count, render(i) → canvas, text(i) → [{str,x,y,w,h}] 비율 좌표 }
        page: 0, cache: new Map(),
        exam: '', subj: '',
        boxes: [],        // { n, parts:[{p,x,y,w,h}], dirty, row? }
        saved: [],        // DB에 있던 줄 (문항)
        savedP: [],       // DB에 있던 줄 (지문)
        sel: null,        // { n, i } (i = parts 순서)
        drag: null, busy: false, thumbs: {}, layouts: [],
    };

    // ── 스타일 · 화면 ──
    const css = `
#qc-modal{position:fixed;inset:0;z-index:9999;background:#eef1f5;display:none;flex-direction:column;font-family:Pretendard,system-ui,sans-serif;color:#1b2430}
#qc-modal.on{display:flex}
.qc-top{display:flex;align-items:center;gap:10px;padding:10px 16px;background:#1e272e;color:#fff}
.qc-top b{font-size:17px}.qc-top .x{margin-left:auto;background:none;border:none;color:#fff;font-size:26px;cursor:pointer;min-width:44px;min-height:40px}
.qc-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 16px;background:#fff;border-bottom:1px solid #d8dee6;font-size:14px}
.qc-bar input,.qc-bar select{font:15px inherit;padding:7px 9px;border:1px solid #cfd6df;border-radius:8px;min-height:38px;background:#fff;color:#1b2430}
.qc-bar label{white-space:nowrap}
.qc-bar .sep{width:1px;height:28px;background:#d8dee6;margin:0 4px}
.qc-btn{border:1px solid #cfd6df;background:#fff;color:#1b2430;border-radius:8px;padding:8px 12px;font:600 14px inherit;cursor:pointer;min-height:38px}
.qc-btn:hover{background:#f3f6fa}.qc-btn:disabled{opacity:.45;cursor:default}
.qc-btn.pri{background:#2b5cd6;border-color:#2b5cd6;color:#fff}.qc-btn.red{color:#d63a2b}
.qc-main{flex:1;display:grid;grid-template-columns:minmax(0,1fr) 300px;gap:12px;padding:12px 16px;min-height:0}
.qc-stage{overflow:auto;background:#fff;border:1px solid #d8dee6;border-radius:10px;position:relative}
.qc-stage .wrap{position:relative;margin:0 auto}
.qc-stage canvas{position:absolute;left:0;top:0;width:100%;height:100%}
#qc-ov{cursor:crosshair;touch-action:none}
.qc-empty{padding:60px 20px;text-align:center;color:#5d6b7a;line-height:1.8}
.qc-side{display:flex;flex-direction:column;gap:8px;min-height:0}
.qc-sel{background:#fff;border:1px solid #d8dee6;border-radius:10px;padding:10px;font-size:13px}
.qc-sel input{width:64px;font:15px inherit;padding:5px;border:1px solid #cfd6df;border-radius:6px}
.qc-list{flex:1;overflow:auto;background:#fff;border:1px solid #d8dee6;border-radius:10px;padding:6px}
.qc-it{display:grid;grid-template-columns:38px minmax(0,1fr);gap:8px;align-items:center;padding:6px;border-radius:8px;cursor:pointer;border:2px solid transparent}
.qc-it:hover{background:#f3f6fa}.qc-it.on{border-color:#2b5cd6}
.qc-it b{font-size:18px;text-align:center;color:#2b5cd6}
.qc-it img{max-width:100%;max-height:70px;display:block;border:1px solid #e3e7ec}
.qc-it small{color:#5d6b7a;font-size:12px}
.qc-tag{display:inline-block;font-size:11px;padding:1px 6px;border-radius:4px;margin-right:4px}
.qc-tag.new{background:#fff3d6;color:#9a6700}.qc-tag.ok{background:#e3f6ec;color:#14965a}
#qc-msg{padding:6px 16px 10px;font-size:13px;color:#5d6b7a;min-height:22px}
#qc-msg.err{color:#d63a2b;font-weight:600}
@media(max-width:820px){.qc-main{grid-template-columns:minmax(0,1fr)}.qc-side{max-height:40vh}}
`;
    const html = `
<div id="qc-modal" role="dialog" aria-label="문항 자르기">
  <div class="qc-top"><b>✂️ 문항 자르기</b><span style="font-size:12px;opacity:.75">시험지 · 문항 이미지는 선생님 계정에서만 보여요</span><button class="x" onclick="__qcClose()" title="닫기">×</button></div>
  <div class="qc-bar">
    시험 <input id="qc-exam" list="qc-exams" placeholder="예: 7월전대실모" style="width:170px"><datalist id="qc-exams"></datalist>
    과목 <select id="qc-subj">${SUBJECTS.map(s => `<option>${s}</option>`).join('')}</select>
    <button class="qc-btn" onclick="__qcLoad()">저장된 것 불러오기</button>
    <span class="sep"></span>
    <label class="qc-btn" style="display:inline-flex;align-items:center">📄 PDF · 이미지 열기<input id="qc-file" type="file" accept="application/pdf,image/*" multiple hidden></label>
    <span id="qc-fname" style="color:#5d6b7a;font-size:12px"></span>
  </div>
  <div class="qc-bar">
    <button class="qc-btn" onclick="__qcGo(-1)" title="이전 쪽">◀</button><span id="qc-pg">0 / 0</span><button class="qc-btn" onclick="__qcGo(1)" title="다음 쪽">▶</button>
    <span class="sep"></span>
    <select id="qc-mode" onchange="__qcMode()" title="문항: 번호마다 / 지문: 여러 문항이 같이 보는 글 · 자료"><option value="q">✂ 문항</option><option value="p">📜 지문</option></select>
    <span id="qc-qmode">다음 번호 <input id="qc-next" type="number" min="1" max="60" value="1" style="width:64px"></span>
    <span id="qc-pmode" style="display:none;background:#f5eef8;border-radius:8px;padding:4px 8px">지문 범위 <input id="qc-pf" type="number" min="1" max="60" value="1" style="width:56px"> ~ <input id="qc-pt" type="number" min="1" max="60" value="3" style="width:56px"> 번</span>
    <label title="두 단 · 두 쪽에 걸친 문항 · 지문: 켜고 그리면 바로 앞 것에 네모가 하나 더 붙어요"><input type="checkbox" id="qc-join"> 앞에 이어 붙이기</label>
    <span class="sep"></span>
    <button class="qc-btn" onclick="__qcAuto(false)" title="공개 PDF(글자가 선택되는 PDF)에서 문항 번호를 찾아 네모를 그려요">🔎 이 쪽 자동</button>
    <button class="qc-btn" onclick="__qcAuto(true)">🔎 모든 쪽 자동</button>
    <span class="sep"></span>
    지난 시험 <select id="qc-lay" style="max-width:190px"><option value="">(과목을 고르면 나와요)</option></select>
    <button class="qc-btn" onclick="__qcLayout()" title="같은 시리즈 지난 시험의 네모 위치를 그대로 얹어요 (스캔본용)">배치 얹기</button>
    <span class="sep"></span>
    <label title="지도 · 그래프 색이 중요하면 끄세요"><input type="checkbox" id="qc-gray" checked> 흑백 저장</label>
    <button class="qc-btn pri" id="qc-save" onclick="__qcSave()">💾 저장</button>
  </div>
  <div class="qc-main">
    <div class="qc-stage" id="qc-stage">
      <div class="qc-empty" id="qc-empty">① 위에서 <b>시험 · 과목</b>을 고르고<br>② <b>PDF · 이미지 열기</b>로 시험지를 여세요.<br>③ 문항을 네모로 드래그하면 번호가 붙고, 다음 번호가 1씩 올라가요.<br><small>네모를 누르면 옮기기 · 모서리로 크기 조절 · Delete 키로 지우기</small><br><small>국어 [1~3] 같은 지문은 왼쪽 위 [📜 지문]으로 바꾸고 범위를 넣은 뒤 지문만 드래그 (한 번만 저장)</small></div>
      <div class="wrap" id="qc-wrap" style="display:none"><canvas id="qc-cv"></canvas><canvas id="qc-ov"></canvas></div>
    </div>
    <div class="qc-side">
      <div class="qc-sel" id="qc-selbox">네모를 누르면 여기서 번호를 고치거나 지울 수 있어요.</div>
      <div class="qc-list" id="qc-list"></div>
    </div>
  </div>
  <div id="qc-msg"></div>
</div>`;

    function mount() {
        if ($('qc-modal')) return;
        const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
        document.body.insertAdjacentHTML('beforeend', html);
        const top = document.querySelector('#admin-content .header-top');
        if (top && !$('qc-open')) {
            const b = document.createElement('button');
            b.id = 'qc-open'; b.textContent = '✂️ 문항 자르기'; b.onclick = () => window.__qcOpen();
            b.style.cssText = 'margin-left:auto;margin-right:8px;background:#fff;color:#2b5cd6;border:1px solid #2b5cd6;padding:7px 12px;border-radius:8px;font-weight:bold;cursor:pointer';
            top.insertBefore(b, top.querySelector('.btn-logout'));
        }
        $('qc-file').addEventListener('change', e => openFiles([...e.target.files]));
        $('qc-subj').addEventListener('change', onKeyChange);
        $('qc-exam').addEventListener('change', onKeyChange);
        bindCanvas();
        document.addEventListener('keydown', e => {
            if (!$('qc-modal').classList.contains('on') || /INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) return;
            if ((e.key === 'Delete' || e.key === 'Backspace') && S.sel) { e.preventDefault(); delPart(); }
            if (e.key === 'ArrowRight' || e.key === 'PageDown') window.__qcGo(1);
            if (e.key === 'ArrowLeft' || e.key === 'PageUp') window.__qcGo(-1);
        });
        new ResizeObserver(() => fit()).observe($('qc-stage'));
    }

    const msg = (t, err) => { const m = $('qc-msg'); m.textContent = t || ''; m.className = err ? 'err' : ''; };
    const dirtyCount = () => S.boxes.filter(b => b.dirty).length + removedRows().length + removedP().length;
    window.__qcMode = () => { const p = $('qc-mode').value === 'p'; $('qc-qmode').style.display = p ? 'none' : ''; $('qc-pmode').style.display = p ? '' : 'none'; };

    window.__qcOpen = function () {
        mount();
        $('qc-modal').classList.add('on');
        fillExamList();
        if (!S.exam) { $('qc-subj').value = '수학'; }
    };
    window.__qcClose = function () {
        if (dirtyCount() && !confirm('저장하지 않은 변경이 있어요. 닫을까요? (다시 열면 그대로 남아 있어요)')) return;
        $('qc-modal').classList.remove('on');
    };

    // 시험 이름 목록: 성적에서 받아 둔 시험 + 이미 자른 시험
    async function fillExamList() {
        const set = new Set();
        (window.__allMockScores || []).forEach(r => r.exam_label && set.add(r.exam_label));
        try {
            const { data } = await db().from(TABLE).select('exam_label').order('updated_at', { ascending: false }).limit(1000);
            (data || []).forEach(r => set.add(r.exam_label));
        } catch (e) { /* 표가 아직 없으면 무시 */ }
        $('qc-exams').innerHTML = [...set].map(l => `<option value="${esc(l)}">`).join('');
    }

    async function onKeyChange() {
        const exam = $('qc-exam').value.trim(), subj = sk($('qc-subj').value);
        if (exam === S.exam && subj === S.subj) return;
        if (dirtyCount() && S.exam && !confirm(`${S.exam} · ${S.subj} 에 저장 안 한 변경이 있어요. 버리고 바꿀까요?`)) {
            $('qc-exam').value = S.exam; $('qc-subj').value = S.subj; return;
        }
        S.exam = exam; S.subj = subj; S.boxes = []; S.saved = []; S.savedP = []; S.sel = null; S.thumbs = {};
        if (exam) await window.__qcLoad(true);
        loadLayouts();
        redraw(); renderList();
    }

    // ── 저장된 자르기 불러오기 ──
    window.__qcLoad = async function (quiet) {
        S.exam = $('qc-exam').value.trim(); S.subj = sk($('qc-subj').value);
        if (!S.exam) { msg('시험 이름을 먼저 넣어 주세요.', true); return; }
        try {
            const { data, error } = await db().from(TABLE).select('*').eq('exam_label', S.exam).eq('subject', S.subj).order('question_num', { ascending: true });
            if (error) throw error;
            S.saved = data || [];
            S.boxes = S.saved.map(r => ({ n: r.question_num, parts: (r.parts || []).map(p => ({ ...p })), dirty: false, row: r }));
            S.savedP = [];
            try { // 지문 (36단계 전이면 조용히 건너뜀)
                const rp = await db().from(PTABLE).select('*').eq('exam_label', S.exam).eq('subject', S.subj).order('q_from', { ascending: true });
                if (!rp.error) S.savedP = rp.data || [];
            } catch (e) { /* 표 없음 */ }
            S.savedP.forEach(r => S.boxes.push({ n: pkey(r.q_from, r.q_to), kind: 'p', from: r.q_from, to: r.q_to, parts: (r.parts || []).map(p => ({ ...p })), dirty: false, row: r }));
            sortBoxes();
            S.sel = null;
            const nums = S.boxes.filter(b => !isP(b)).map(b => b.n);
            $('qc-next').value = nums.length ? Math.max(...nums) + 1 : 1;
            await loadThumbs();
            msg(S.saved.length || S.savedP.length ? `${S.exam} · ${S.subj}: 저장된 문항 ${S.saved.length}개${S.savedP.length ? ` · 지문 ${S.savedP.length}개` : ''}를 불러왔어요.` : (quiet ? '' : '저장된 문항이 아직 없어요.'));
        } catch (e) {
            msg('불러오기 실패: ' + (e.message || e) + ' (work_step35.sql 실행했는지 확인)', true);
        }
        redraw(); renderList();
    };

    async function loadThumbs() {
        const paths = S.saved.concat(S.savedP).map(r => r.image_path).filter(Boolean);
        S.thumbs = {};
        if (!paths.length) return;
        try {
            const { data } = await db().storage.from(BUCKET).createSignedUrls(paths, 3600);
            (data || []).forEach(d => { if (d.signedUrl) S.thumbs[d.path] = d.signedUrl; });
        } catch (e) { /* 미리보기 그림만 없음 */ }
    }

    // ── 같은 시리즈 지난 시험 배치 목록 ──
    async function loadLayouts() {
        const sel = $('qc-lay');
        S.layouts = [];
        try {
            const { data } = await db().from(TABLE).select('exam_label,question_num,parts,updated_at')
                .eq('subject', S.subj).order('updated_at', { ascending: false }).limit(1000);
            const by = new Map();
            (data || []).filter(r => r.exam_label !== S.exam).forEach(r => {
                if (!by.has(r.exam_label)) by.set(r.exam_label, { label: r.exam_label, rows: [], same: examType(r.exam_label) === examType(S.exam) });
                by.get(r.exam_label).rows.push(r);
            });
            S.layouts = [...by.values()].sort((a, b) => (b.same - a.same)); // 같은 시리즈 먼저 (그 안에서는 최근 순)
        } catch (e) { /* 표가 없으면 빈 목록 */ }
        sel.innerHTML = S.layouts.length
            ? S.layouts.map((l, i) => `<option value="${i}">${l.same ? '★ ' : ''}${esc(l.label)} (${l.rows.length}문항)</option>`).join('')
            : '<option value="">같은 과목 지난 배치 없음</option>';
    }

    window.__qcLayout = function () {
        const l = S.layouts[+$('qc-lay').value];
        if (!l) { msg('얹을 지난 배치가 없어요.', true); return; }
        if (!S.src) { msg('먼저 이번 시험지 파일을 열어 주세요.', true); return; }
        let add = 0, skip = 0;
        l.rows.forEach(r => {
            if (S.boxes.some(b => b.n === r.question_num)) { skip++; return; }
            const parts = (r.parts || []).filter(p => p.p < S.src.count).map(p => ({ ...p }));
            if (!parts.length) return;
            S.boxes.push({ n: r.question_num, parts, dirty: true }); add++;
        });
        bumpNext(); redraw(); renderList();
        msg(`${l.label} 배치로 ${add}문항을 얹었어요${skip ? ` (이미 있는 ${skip}문항은 그대로)` : ''}. 어긋난 네모는 끌어서 맞춰 주세요.`);
    };

    // ── 파일 열기 (PDF는 브라우저에서 바로 그림으로) ──
    let pdfLoading = null;
    function loadPdfJs() {
        if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
        if (!pdfLoading) pdfLoading = new Promise((ok, no) => {
            const s = document.createElement('script'); s.src = PDFJS;
            s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER; ok(window.pdfjsLib); };
            s.onerror = () => { pdfLoading = null; no(new Error('PDF 도구를 불러오지 못했어요 (인터넷 연결 확인)')); };
            document.head.appendChild(s);
        });
        return pdfLoading;
    }

    async function openFiles(files) {
        if (!files.length) return;
        msg('파일 여는 중…');
        try {
            const pdf = files.find(f => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
            if (pdf) S.src = await pdfSource(pdf);
            else S.src = await imageSource(files.filter(f => f.type.startsWith('image/')).sort((a, b) => a.name.localeCompare(b.name, 'ko', { numeric: true })));
            useSource();
        } catch (e) { msg('파일을 열지 못했어요: ' + (e.message || e), true); }
        $('qc-file').value = '';
    }
    window.__qcUseSource = (src) => { mount(); S.src = src; useSource(); }; // 미리보기용

    function useSource() {
        S.cache.clear(); S.page = 0;
        $('qc-fname').textContent = `${S.src.name} · ${S.src.count}쪽${S.src.hasText === false ? ' · 스캔본(글자층 없음)' : ''}`;
        $('qc-empty').style.display = 'none'; $('qc-wrap').style.display = '';
        showPage();
        msg(S.src.hasText === false ? '스캔본이에요. [지난 시험 배치 얹기]를 쓰거나 직접 드래그해 주세요.' : '문항을 네모로 드래그하거나 [🔎 자동]을 눌러 보세요.');
    }

    async function pdfSource(file) {
        const lib = await loadPdfJs();
        const doc = await lib.getDocument({ data: await file.arrayBuffer() }).promise;
        const src = {
            name: file.name, count: doc.numPages, hasText: null,
            async render(i) {
                const pg = await doc.getPage(i + 1), vp1 = pg.getViewport({ scale: 1 });
                const vp = pg.getViewport({ scale: RENDER_W / vp1.width });
                const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
                const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
                await pg.render({ canvasContext: g, viewport: vp }).promise;
                return c;
            },
            async text(i) {
                const pg = await doc.getPage(i + 1), vp = pg.getViewport({ scale: 1 });
                const tc = await pg.getTextContent();
                return tc.items.filter(it => it.str && it.str.trim()).map(it => {
                    const t = lib.Util.transform(vp.transform, it.transform);
                    const fh = Math.hypot(t[2], t[3]);
                    return { str: it.str, x: t[4] / vp.width, y: (t[5] - fh) / vp.height, w: (it.width || 0) / vp.width, h: fh / vp.height };
                });
            },
        };
        try { src.hasText = (await src.text(0)).length > 5; } catch (e) { src.hasText = false; }
        return src;
    }

    async function imageSource(files) {
        if (!files.length) throw new Error('PDF나 이미지 파일을 골라 주세요');
        const imgs = await Promise.all(files.map(f => new Promise((ok, no) => {
            const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error(f.name + ' 을 읽지 못했어요')); im.src = URL.createObjectURL(f);
        })));
        return {
            name: files.length > 1 ? `${files[0].name} 외 ${files.length - 1}개` : files[0].name, count: imgs.length, hasText: false,
            async render(i) {
                const im = imgs[i], sc = Math.min(1, RENDER_W / im.naturalWidth);
                const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * sc); c.height = Math.round(im.naturalHeight * sc);
                c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c;
            },
            async text() { return []; },
        };
    }

    async function getPage(i) {
        if (S.cache.has(i)) { const c = S.cache.get(i); S.cache.delete(i); S.cache.set(i, c); return c; }
        const c = await S.src.render(i);
        S.cache.set(i, c);
        while (S.cache.size > 4) S.cache.delete(S.cache.keys().next().value); // 메모리 아끼기
        return c;
    }

    let showSeq = 0;
    async function showPage() {
        if (!S.src) return;
        const my = ++showSeq;
        $('qc-pg').textContent = `${S.page + 1} / ${S.src.count}`;
        const c = await getPage(S.page);
        if (my !== showSeq) return;
        const cv = $('qc-cv'), ov = $('qc-ov');
        cv.width = c.width; cv.height = c.height; cv.getContext('2d').drawImage(c, 0, 0);
        ov.width = c.width; ov.height = c.height;
        fit(); redraw();
    }
    function fit() {
        const cv = $('qc-cv'); if (!cv || !cv.width) return;
        const box = $('qc-stage'), w = Math.min(box.clientWidth - 16, cv.width);
        const wrap = $('qc-wrap'); wrap.style.width = w + 'px'; wrap.style.height = (w * cv.height / cv.width) + 'px';
    }
    window.__qcGo = (d) => {
        if (!S.src) return;
        const p = Math.max(0, Math.min(S.src.count - 1, S.page + d));
        if (p !== S.page) { S.page = p; S.sel = null; showPage(); renderSel(); }
    };

    // ── 그리기 ──
    function redraw() {
        const ov = $('qc-ov'); if (!ov || !ov.width) return;
        const g = ov.getContext('2d'), W = ov.width, H = ov.height;
        g.clearRect(0, 0, W, H);
        const all = S.boxes.flatMap(b => b.parts.map((p, i) => ({ b, p, i }))).filter(o => o.p.p === S.page);
        if (S.drag && S.drag.kind === 'new') all.push({ b: { n: '?' }, p: S.drag.rect, i: 0, tmp: true });
        all.forEach(({ b, p, i, tmp }) => {
            const on = S.sel && S.sel.n === b.n && S.sel.i === i;
            const col = tmp ? '#2b5cd6' : isP(b) ? (b.dirty ? '#b05cc8' : '#7d3c98') : b.dirty ? '#e67e22' : '#14965a';
            g.fillStyle = on ? 'rgba(43,92,214,.14)' : 'rgba(43,92,214,.06)';
            g.fillRect(p.x * W, p.y * H, p.w * W, p.h * H);
            g.lineWidth = on ? 5 : 3; g.strokeStyle = on ? '#2b5cd6' : col; g.setLineDash(tmp ? [12, 8] : []);
            g.strokeRect(p.x * W, p.y * H, p.w * W, p.h * H); g.setLineDash([]);
            if (!tmp) {
                const label = (isP(b) ? '지문 ' : '') + (b.parts.length > 1 ? `${lab(b)}-${i + 1}` : lab(b));
                g.font = 'bold 30px sans-serif'; const tw = g.measureText(label).width + 20;
                g.fillStyle = on ? '#2b5cd6' : col; g.fillRect(p.x * W, p.y * H, tw, 40);
                g.fillStyle = '#fff'; g.fillText(label, p.x * W + 10, p.y * H + 30);
            }
            if (on) { g.fillStyle = '#2b5cd6'; corners(p).forEach(([x, y]) => g.fillRect(x * W - 9, y * H - 9, 18, 18)); }
        });
    }
    const corners = (p) => [[p.x, p.y], [p.x + p.w, p.y], [p.x, p.y + p.h], [p.x + p.w, p.y + p.h]];

    function bindCanvas() {
        const ov = $('qc-ov');
        const pos = (e) => { const r = ov.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, k: 14 / r.width, kh: 14 / r.height }; };
        ov.addEventListener('pointerdown', e => {
            if (!S.src || S.busy) return;
            const m = pos(e); ov.setPointerCapture(e.pointerId);
            const cur = S.sel && partOf(S.sel);
            if (cur && cur.p === S.page) { // 모서리 잡기
                const ci = corners(cur).findIndex(([x, y]) => Math.abs(x - m.x) < m.k && Math.abs(y - m.y) < m.kh);
                if (ci >= 0) { S.drag = { kind: 'resize', ci, start: { ...cur }, m }; return; }
            }
            const hit = S.boxes.flatMap(b => b.parts.map((p, i) => ({ b, p, i }))).reverse()
                .find(o => o.p.p === S.page && m.x >= o.p.x && m.x <= o.p.x + o.p.w && m.y >= o.p.y && m.y <= o.p.y + o.p.h);
            if (hit) { S.sel = { n: hit.b.n, i: hit.i }; S.drag = { kind: 'move', start: { ...hit.p }, m }; renderSel(); renderList(); redraw(); return; }
            S.sel = null; renderSel();
            S.drag = { kind: 'new', m, rect: { p: S.page, x: m.x, y: m.y, w: 0, h: 0 } };
        });
        ov.addEventListener('pointermove', e => {
            if (!S.drag) return;
            const m = pos(e), d = S.drag, dx = m.x - d.m.x, dy = m.y - d.m.y;
            if (d.kind === 'new') d.rect = { p: S.page, x: Math.min(m.x, d.m.x), y: Math.min(m.y, d.m.y), w: Math.abs(dx), h: Math.abs(dy) };
            else {
                const p = partOf(S.sel), s = d.start;
                if (d.kind === 'move') { p.x = clamp(s.x + dx, 0, 1 - s.w); p.y = clamp(s.y + dy, 0, 1 - s.h); }
                else {
                    let x1 = s.x, y1 = s.y, x2 = s.x + s.w, y2 = s.y + s.h;
                    if (d.ci === 0 || d.ci === 2) x1 = clamp(s.x + dx, 0, x2 - .02); else x2 = clamp(x2 + dx, x1 + .02, 1);
                    if (d.ci === 0 || d.ci === 1) y1 = clamp(s.y + dy, 0, y2 - .02); else y2 = clamp(y2 + dy, y1 + .02, 1);
                    Object.assign(p, { x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
                }
                boxOf(S.sel.n).dirty = true;
            }
            redraw();
        });
        const end = () => {
            const d = S.drag; S.drag = null; if (!d) return;
            if (d.kind === 'new') {
                const r = d.rect;
                if (r.w > .03 && r.h > .02) addRect({ p: r.p, x: r4(r.x), y: r4(r.y), w: r4(r.w), h: r4(r.h) });
            } else { const p = partOf(S.sel); ['x', 'y', 'w', 'h'].forEach(k => p[k] = r4(p[k])); renderList(); }
            redraw();
        };
        ov.addEventListener('pointerup', end); ov.addEventListener('pointercancel', end);
    }
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const boxOf = (n) => S.boxes.find(b => String(b.n) === String(n));
    const partOf = (sel) => { const b = sel && boxOf(sel.n); return b && b.parts[sel.i]; };

    function addRect(rect) {
        const join = $('qc-join').checked;
        if ($('qc-mode').value === 'p') return addPassage(rect, join);
        let n = Math.max(1, +$('qc-next').value || 1);
        if (join) {
            const prev = boxOf(n - 1) || S.boxes.filter(b => !isP(b)).slice(-1)[0];
            if (prev) { prev.parts.push(rect); prev.dirty = true; S.sel = { n: prev.n, i: prev.parts.length - 1 }; $('qc-join').checked = false; renderSel(); renderList(); msg(`${prev.n}번에 네모를 이어 붙였어요 (저장하면 위아래로 붙은 그림 한 장).`); return; }
        }
        const old = boxOf(n);
        if (old && !confirm(`${n}번은 이미 있어요. 새 네모로 바꿀까요?`)) return;
        if (old) { old.parts = [rect]; old.dirty = true; } else S.boxes.push({ n, parts: [rect], dirty: true });
        sortBoxes();
        S.sel = { n, i: 0 };
        $('qc-next').value = n + 1;
        renderSel(); renderList();
        msg(`${n}번 네모를 그렸어요. 다음은 ${n + 1}번.`);
    }
    function bumpNext() { const nums = S.boxes.filter(b => !isP(b)).map(b => b.n); $('qc-next').value = nums.length ? Math.max(...nums) + 1 : 1; sortBoxes(); }
    let lastP = null;
    function addPassage(rect, join) {
        if (join && lastP && boxOf(lastP)) {
            const b = boxOf(lastP); b.parts.push(rect); b.dirty = true; S.sel = { n: b.n, i: b.parts.length - 1 };
            $('qc-join').checked = false; renderSel(); renderList(); msg(`지문 ${lab(b)}에 네모를 이어 붙였어요 (저장하면 위아래로 붙은 그림 한 장).`); return;
        }
        const f = parseInt($('qc-pf').value, 10), t = parseInt($('qc-pt').value, 10);
        if (!f || !t || f < 1 || t > 60 || f > t) { msg('지문 범위를 바르게 넣어 주세요 (예: 1 ~ 3).', true); return; }
        const n = pkey(f, t), old = boxOf(n);
        if (old && !confirm(`지문 [${f}~${t}]은 이미 있어요. 새 네모로 바꿀까요?`)) return;
        if (old) { old.parts = [rect]; old.dirty = true; } else S.boxes.push({ n, kind: 'p', from: f, to: t, parts: [rect], dirty: true });
        sortBoxes(); S.sel = { n, i: 0 }; lastP = n;
        const len = t - f; $('qc-pf').value = t + 1; $('qc-pt').value = Math.min(60, t + 1 + len);
        renderSel(); renderList();
        msg(`지문 [${f}~${t}]을 그렸어요. 다음 지문 범위는 ${t + 1}~${Math.min(60, t + 1 + len)} (다르면 고쳐 주세요). 두 단에 걸치면 [앞에 이어 붙이기].`);
    }
    window.__qcRange = (fv, tv) => {
        const b = S.sel && boxOf(S.sel.n), f = parseInt(fv, 10), t = parseInt(tv, 10);
        if (!isP(b) || !f || !t || f > t || f < 1 || t > 60) { renderSel(); return; }
        const n = pkey(f, t);
        if (n === b.n) return;
        if (boxOf(n)) { msg(`지문 [${f}~${t}]이 이미 있어요.`, true); renderSel(); return; }
        Object.assign(b, { n, from: f, to: t, dirty: true }); S.sel.n = n; lastP = n; sortBoxes(); renderList(); redraw(); renderSel();
    };

    function delPart() {
        const b = S.sel && boxOf(S.sel.n); if (!b) return;
        b.parts.splice(S.sel.i, 1); b.dirty = true;
        if (!b.parts.length) S.boxes = S.boxes.filter(x => x !== b);
        msg(`${S.sel.n}번 네모를 지웠어요 (저장해야 반영).`);
        S.sel = null; renderSel(); renderList(); redraw();
    }
    window.__qcDelPart = delPart;
    window.__qcDelBox = () => { if (!S.sel) return; const b = boxOf(S.sel.n); if (!b) return; S.boxes = S.boxes.filter(x => x !== b); S.sel = null; renderSel(); renderList(); redraw(); msg(`${isP(b) ? '지문 ' + lab(b) : b.n + '번'}을 지웠어요 (저장해야 반영).`); };
    window.__qcRenum = (v) => {
        const b = S.sel && boxOf(S.sel.n), n = parseInt(v, 10);
        if (!b || isP(b) || !n || n < 1 || n > 60 || n === b.n) return;
        if (boxOf(n)) { msg(`${n}번이 이미 있어요. 그 번호를 먼저 지우거나 바꿔 주세요.`, true); renderSel(); return; }
        b.n = n; b.dirty = true; S.sel.n = n; sortBoxes(); renderList(); redraw(); renderSel();
    };

    function renderSel() {
        const el = $('qc-selbox'), b = S.sel && boxOf(S.sel.n);
        if (!b) { el.innerHTML = '네모를 누르면 여기서 번호를 고치거나 지울 수 있어요.'; return; }
        if (isP(b)) {
            el.innerHTML = `<b style="font-size:15px;color:#7d3c98">지문 ${lab(b)}</b>${b.parts.length > 1 ? ` (네모 ${S.sel.i + 1}/${b.parts.length})` : ''}
                <div style="margin-top:6px">범위 <input type="number" id="qc-sf" value="${b.from}" min="1" max="60"> ~ <input type="number" id="qc-st" value="${b.to}" min="1" max="60" onchange="__qcRange(document.getElementById('qc-sf').value, this.value)"> <button class="qc-btn" onclick="__qcRange(document.getElementById('qc-sf').value, document.getElementById('qc-st').value)">바꾸기</button></div>
                <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button class="qc-btn red" onclick="__qcDelPart()">이 네모 지우기</button>${b.parts.length > 1 ? '<button class="qc-btn red" onclick="__qcDelBox()">이 지문 전부</button>' : ''}</div>`;
            return;
        }
        el.innerHTML = `<b style="font-size:15px">${b.n}번</b>${b.parts.length > 1 ? ` (네모 ${S.sel.i + 1}/${b.parts.length})` : ''}
            · 번호 <input type="number" value="${b.n}" min="1" max="60" onchange="__qcRenum(this.value)">
            <div style="margin-top:8px;display:flex;gap:6px;flex-wrap:wrap"><button class="qc-btn red" onclick="__qcDelPart()">이 네모 지우기</button>${b.parts.length > 1 ? '<button class="qc-btn red" onclick="__qcDelBox()">이 번호 전부</button>' : ''}</div>`;
    }

    function removedRows() { return S.saved.filter(r => !S.boxes.some(b => !isP(b) && b.n === r.question_num)); }
    function removedP() { return S.savedP.filter(r => !S.boxes.some(b => isP(b) && b.from === r.q_from && b.to === r.q_to)); }

    function renderList() {
        const el = $('qc-list'); if (!el) return;
        const rm = removedRows().concat(removedP());
        const head = `<div style="padding:4px 6px 8px;font-size:13px"><b>${esc(S.exam || '시험 미선택')} · ${esc(S.subj)}</b><br>문항 ${S.boxes.filter(b => !isP(b)).length}개${S.boxes.some(isP) ? ` · 지문 ${S.boxes.filter(isP).length}개` : ''} · <span style="color:#9a6700">저장 전 ${S.boxes.filter(b => b.dirty).length}</span>${rm.length ? ` · <span style="color:#d63a2b">지울 것 ${rm.length}</span>` : ''}</div>`;
        el.innerHTML = head + (S.boxes.length ? S.boxes.map(b => {
            const th = !b.dirty && b.row && S.thumbs[b.row.image_path];
            const pages = [...new Set(b.parts.map(p => p.p + 1))].join('·');
            return `<div class="qc-it ${S.sel && S.sel.n === b.n ? 'on' : ''}" onclick="__qcPick('${b.n}')"><b style="${isP(b) ? 'font-size:12px;color:#7d3c98' : ''}">${isP(b) ? '지문<br>' + lab(b) : b.n}</b><div>
                ${th ? `<img src="${esc(th)}" alt="${esc(lab(b))}">` : ''}
                <span class="qc-tag ${b.dirty ? 'new' : 'ok'}">${b.dirty ? '저장 전' : '저장됨'}</span><small>${pages}쪽${b.parts.length > 1 ? ` · 네모 ${b.parts.length}개` : ''}</small></div></div>`;
        }).join('') : '<div style="padding:20px 8px;color:#5d6b7a;font-size:13px;text-align:center">아직 자른 문항이 없어요.</div>');
    }
    window.__qcPick = (n) => {
        const b = boxOf(n); if (!b) return;
        S.sel = { n: b.n, i: 0 };
        if (S.src && b.parts[0] && b.parts[0].p !== S.page && b.parts[0].p < S.src.count) { S.page = b.parts[0].p; showPage(); }
        renderSel(); renderList(); redraw();
    };

    // ── 자동 찾기 (공개 PDF 글자층) ──
    function detect(items) {
        const body = items.filter(it => it.y > 0.04 && it.y < 0.95);
        if (body.length < 5) return [];
        const col = (it) => (it.x < 0.5 ? 0 : 1);
        const bounds = [0, 1].map(c => {
            const xs = body.filter(it => col(it) === c);
            if (!xs.length) return null;
            return { x1: Math.min(...xs.map(i => i.x)), x2: Math.max(...xs.map(i => i.x + i.w)), y2: Math.max(...xs.map(i => i.y + i.h)) };
        });
        // 줄 맨 앞의 "13." 같은 글자 (단 왼쪽 끝 가까이)
        let cands = body.map(it => {
            const m = it.str.trim().match(/^(\d{1,2})\s*\.(?!\d)/);
            if (!m) return null;
            const b = bounds[col(it)];
            if (!b || it.x - b.x1 > 0.035) return null;
            return { n: +m[1], c: col(it), x: it.x, y: it.y };
        }).filter(Boolean);
        cands.sort((a, b) => a.c - b.c || a.y - b.y);
        const out = []; let last = 0;
        cands.forEach(c => { if (c.n > last && (last === 0 || c.n <= last + 5) && c.n <= 60) { out.push(c); last = c.n; } });
        return out.map((c, k) => {
            const b = bounds[c.c], nx = out[k + 1] && out[k + 1].c === c.c ? out[k + 1] : null;
            const y = Math.max(0, c.y - 0.012), y2 = nx ? nx.y - 0.012 : Math.min(1, b.y2 + 0.008);
            return { n: c.n, rect: { x: r4(Math.max(0, b.x1 - 0.01)), y: r4(y), w: r4(Math.min(1, b.x2 + 0.01) - Math.max(0, b.x1 - 0.01)), h: r4(Math.max(0.03, y2 - y)) } };
        });
    }
    window.__qcAuto = async function (all) {
        if (!S.src) { msg('먼저 시험지 파일을 열어 주세요.', true); return; }
        if (S.src.hasText === false) { msg('이 파일은 스캔본이라 글자층이 없어요. [지난 시험 배치 얹기]를 쓰거나 직접 드래그해 주세요.', true); return; }
        const pages = all ? [...Array(S.src.count).keys()] : [S.page];
        let add = 0, skip = 0;
        for (const p of pages) {
            msg(`자동 찾는 중… ${p + 1}쪽`);
            const found = detect(await S.src.text(p));
            found.forEach(f => {
                if (boxOf(f.n)) { skip++; return; }
                S.boxes.push({ n: f.n, parts: [{ p, ...f.rect }], dirty: true }); add++;
            });
        }
        bumpNext(); redraw(); renderList();
        msg(add ? `${add}문항을 자동으로 찾았어요${skip ? ` (이미 있는 ${skip}문항은 그대로)` : ''}. 지문 · 그림이 잘렸는지 확인하고 고쳐 주세요.`
            : '문항 번호를 찾지 못했어요. 직접 드래그해 주세요.', !add);
    };

    // ── 저장 ──
    async function makeImage(b) {
        const pieces = [];
        for (const p of b.parts) {
            const c = await getPage(p.p);
            const sx = Math.round(p.x * c.width), sy = Math.round(p.y * c.height), sw = Math.round(p.w * c.width), sh = Math.round(p.h * c.height);
            pieces.push({ c, sx, sy, sw, sh });
        }
        const maxW = Math.max(...pieces.map(x => x.sw)), sc = Math.min(1, MAX_W / maxW), gap = 10;
        const out = document.createElement('canvas');
        out.width = Math.round(maxW * sc);
        out.height = Math.round(pieces.reduce((a, x) => a + x.sh * sc, 0) + gap * (pieces.length - 1));
        const g = out.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height);
        let y = 0;
        pieces.forEach(x => { g.drawImage(x.c, x.sx, x.sy, x.sw, x.sh, 0, y, Math.round(x.sw * sc), Math.round(x.sh * sc)); y += Math.round(x.sh * sc) + gap; });
        if ($('qc-gray').checked) {
            const im = g.getImageData(0, 0, out.width, out.height), d = im.data;
            for (let i = 0; i < d.length; i += 4) { const v = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114; d[i] = d[i + 1] = d[i + 2] = v; }
            g.putImageData(im, 0, 0);
        }
        let blob = await new Promise(ok => out.toBlob(ok, 'image/webp', 0.72));
        if (!blob || blob.type !== 'image/webp') blob = await new Promise(ok => out.toBlob(ok, 'image/jpeg', 0.8)); // 사파리 등
        return { blob, w: out.width, h: out.height };
    }

    window.__qcSave = async function () {
        if (S.busy) return;
        S.exam = $('qc-exam').value.trim(); S.subj = sk($('qc-subj').value);
        if (!S.exam) { msg('시험 이름을 넣어 주세요.', true); return; }
        const todo = S.boxes.filter(b => b.dirty), rm = removedRows(), rmP = removedP();
        if (!todo.length && !rm.length && !rmP.length) { msg('바뀐 것이 없어요.'); return; }
        if (todo.length && !S.src) { msg('새 네모를 저장하려면 시험지 파일이 열려 있어야 해요.', true); return; }
        if (todo.some(b => b.parts.some(p => p.p >= S.src.count))) { msg('열린 파일보다 쪽 수가 많은 네모가 있어요. 맞는 파일을 열어 주세요.', true); return; }
        if ((rm.length || rmP.length) && !confirm(`${rm.map(r => r.question_num + '번').concat(rmP.map(r => `지문[${r.q_from}~${r.q_to}]`)).join(', ')} 은(는) 저장된 것에서 지워요. 계속할까요?`)) return;
        S.busy = true; $('qc-save').disabled = true;
        let ok = 0, fail = 0, bytes = 0;
        try {
            for (const b of todo) {
                msg(`저장 중… ${isP(b) ? '지문 ' + lab(b) : b.n + '번'} (${ok + fail + 1}/${todo.length})`);
                try {
                    const img = await makeImage(b);
                    const ext = img.blob.type === 'image/webp' ? 'webp' : 'jpg';
                    const path = `q/${uuid()}.${ext}`;
                    const up = await db().storage.from(BUCKET).upload(path, img.blob, { contentType: img.blob.type, upsert: false });
                    if (up.error) throw up.error;
                    const base = { exam_label: S.exam, subject: S.subj, parts: b.parts, image_path: path, img_w: img.w, img_h: img.h, img_bytes: img.blob.size, src_name: S.src.name };
                    const row = isP(b) ? { ...base, q_from: b.from, q_to: b.to } : { ...base, question_num: b.n };
                    const { data, error } = isP(b)
                        ? await db().from(PTABLE).upsert(row, { onConflict: 'exam_label,subject,q_from,q_to' }).select()
                        : await db().from(TABLE).upsert(row, { onConflict: 'exam_label,subject,question_num' }).select();
                    if (error) { await db().storage.from(BUCKET).remove([path]); throw error; }
                    const old = (isP(b) ? S.savedP.find(r => r.q_from === b.from && r.q_to === b.to) : S.saved.find(r => r.question_num === b.n)) || b.row;
                    if (old && old.image_path && old.image_path !== path) await db().storage.from(BUCKET).remove([old.image_path]);
                    b.row = (data && data[0]) || row; b.dirty = false; ok++; bytes += img.blob.size;
                } catch (e) { fail++; console.error('자르기 저장 실패', b.n, e); }
            }
            for (const r of rm) {
                const { error } = await db().from(TABLE).delete().eq('id', r.id);
                if (!error && r.image_path) await db().storage.from(BUCKET).remove([r.image_path]);
            }
            for (const r of rmP) {
                const { error } = await db().from(PTABLE).delete().eq('id', r.id);
                if (!error && r.image_path) await db().storage.from(BUCKET).remove([r.image_path]);
            }
            const left = S.boxes.filter(b => b.dirty); // 실패한 것은 화면에 남김
            await window.__qcLoad(true);
            left.forEach(b => { S.boxes = S.boxes.filter(x => String(x.n) !== String(b.n)); S.boxes.push(b); });
            bumpNext(); renderList(); redraw();
            fillExamList();
            msg(`저장 완료: ${ok}개${ok ? ` (약 ${Math.round(bytes / 1024)}KB, 하나당 ${Math.round(bytes / 1024 / ok)}KB)` : ''}${rm.length + rmP.length ? ` · 지움 ${rm.length + rmP.length}` : ''}${fail ? ` · 실패 ${fail}문항 (다시 저장 눌러 주세요)` : ''}`, !!fail);
        } finally { S.busy = false; $('qc-save').disabled = false; }
    };

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount); else mount();
})();
