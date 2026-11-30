// =====================================================================
// 오답노트 (wrongnote.js) v3.19 — 관리 페이지에 붙이는 별도 파일. admin.js 는 고치지 않음.
// - index.html 에서 admin.js · crop.js 다음 줄에 <script src="wrongnote.js"></script>
// - ① 머리글 [📝 오답노트]: 시험 → 학생(담임 반) → 틀린 문항(그림 + 내 답 · 정답 · 배점 · 정답률 · ①~⑤ · 출제 영역) → A4 인쇄
// - ② 정오표 상세 분석: 문항 그림이 저장된 번호에 🖼 → 누르면 그림 보기
// - 지문(mock_passage_crop, 36단계)이 있으면 틀린 문항 앞에 한 번만 붙임 · 정오표 팝업에도 같이
// - 새 SQL 없음(지문 표는 work_step36): 이미 있는 함수(mock_answer_list · key · mine · dist · vals)와
//   표 mock_question_crop · mock_question_info · mock_scores · student, 저장소 exam-images 를 읽기만 함
// =====================================================================
(function () {
    window.__wnVer = '3.19';
    const BUCKET = 'exam-images', TABLE = 'mock_question_crop', PTABLE = 'mock_passage_crop';
    const MARK = ['', '①', '②', '③', '④', '⑤'];
    const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const $ = (id) => document.getElementById(id);
    const sk = (s) => window.__subjKey(s);
    const myName = () => { try { return typeof loggedInManager !== 'undefined' && loggedInManager ? loggedInManager : localStorage.getItem('managerName'); } catch (e) { return null; } };

    // ── 문항 그림 (자르기 표 + 비공개 저장소) ──
    const cropCache = {};
    function getCrops(exam) {
        if (!cropCache[exam]) {
            cropCache[exam] = _supabase.from(TABLE).select('subject,question_num,image_path,img_w,img_h').eq('exam_label', exam)
                .then(r => { if (r.error) { delete cropCache[exam]; return []; } return r.data || []; })
                .catch(() => { delete cropCache[exam]; return []; });
        }
        return cropCache[exam];
    }
    const passCache = {};
    function getPassages(exam) {
        if (!passCache[exam]) {
            passCache[exam] = Promise.resolve(_supabase.from(PTABLE).select('id,subject,q_from,q_to,image_path,parts,img_w,img_h').eq('exam_label', exam))
                .then(r => (r && !r.error ? r.data || [] : [])) // 36단계 전이면 빈 목록
                .catch(() => []);
        }
        return passCache[exam];
    }
    // 답안 과목 + 번호 → 자르기에서 쓴 과목 이름 (국어 1~34 = 국어, 35~ = 언어와매체 · 화법과작문 / 수학 1~22 = 수학, 23~ = 미적분 등)
    function cropSubj(sub, q) {
        const s = String(sub || '').replace(/\s/g, '');
        if (s === '국어공통' || (s.startsWith('국어') && q <= 34)) return '국어';
        if (s === '수학공통' || (s.startsWith('수학') && q <= 22)) return '수학';
        return window.__ansSubjKey(s);
    }
    const findPass = (rows, sub, q) => { const cs = cropSubj(sub, q); return rows.find(r => sk(r.subject) === cs && Number(r.q_from) <= q && q <= Number(r.q_to) && r.image_path); };
    const findCrop = (rows, sub, q) => { const cs = cropSubj(sub, q); return rows.find(r => Number(r.question_num) === q && sk(r.subject) === cs && r.image_path); };
    const urlCache = {};
    async function signUrls(paths) {
        const now = Date.now();
        const need = [...new Set(paths)].filter(p => p && !(urlCache[p] && urlCache[p].t > now - 45 * 60e3));
        for (let i = 0; i < need.length; i += 100) {
            try {
                const { data } = await _supabase.storage.from(BUCKET).createSignedUrls(need.slice(i, i + 100), 3600);
                (data || []).forEach(d => { if (d.signedUrl) urlCache[d.path] = { url: d.signedUrl, t: now }; });
            } catch (e) { console.warn('문항 그림 주소 실패(무시):', e); }
        }
        const out = {}; paths.forEach(p => { out[p] = urlCache[p] && urlCache[p].url; }); return out;
    }

    // 시험지 그림 깨끗하게 (브라우저에서만, 저장된 그림은 그대로)
    //   1) 가장자리 세로줄 · 가로줄(단 구분선 · 테두리, 그림 높이 · 폭의 88% 이상 이어진 선)을 찾으면 그 바깥까지 잘라 냄 → 옆 단 글자 조각도 같이 빠짐
    //   2) 위 · 아래 가장자리의 얇은 조각(앞뒤 문제 글자 끝부분 등)이 빈 줄로 떨어져 있으면 잘라 냄
    //   3) 아주 옅은 회색(종이 얼룩 · 티끌)은 흰색으로
    //   4) 글자 둘레로 흰 여백을 고르게 남기고 잘라 냄 (작은 티끌은 무시)
    function cleanCanvas(c, opt) {
        const PASS = !!(opt && opt.pass); // 지문: 상자 테두리도 지움 (여러 단에 걸친 상자가 조각나 어색해지므로)
        const W = c.width, H = c.height;
        if (W < 20 || H < 20) return c;
        const g = c.getContext('2d'), img = g.getImageData(0, 0, W, H), d = img.data;
        const L = new Uint8ClampedArray(W * H);
        for (let p = 0, i = 0; p < W * H; p++, i += 4) L[p] = d[i] * .299 + d[i + 1] * .587 + d[i + 2] * .114;
        const DARK = 170;
        const cols = new Uint32Array(W), rows = new Uint32Array(H);
        for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (L[y * W + x] < DARK) { cols[x]++; rows[y]++; }
        let x0 = 0, x1 = W, y0 = 0, y1 = H;
        const ex = Math.max(6, Math.round(W * 0.08)), ey = Math.max(6, Math.round(H * 0.05));
        for (let x = 0; x < ex; x++) if (cols[x] > H * 0.88) x0 = x + 1;               // 왼쪽 가장자리 세로줄
        for (let x = W - 1; x >= W - ex; x--) if (cols[x] > H * 0.88) x1 = Math.min(x1, x); // 오른쪽 가장자리 세로줄
        for (let y = 0; y < ey; y++) if (rows[y] > W * 0.88) y0 = y + 1;               // 위 가장자리 가로줄
        for (let y = H - 1; y >= H - ey; y--) if (rows[y] > W * 0.88) y1 = Math.min(y1, y); // 아래 가장자리 가로줄
        // 가장자리 쪽 중간까지만 남은 세로줄 (단 구분선 · 박스 선 조각) 지우기
        // 위 · 아래 끝에 가로줄이 붙어 있으면 <보기> 상자 등으로 보고 그대로 둠
        // 띠는 그림 가장자리가 아니라 '글자가 있는 범위'의 양 끝 기준 (네모를 넉넉하게 그려 오른쪽 · 왼쪽에 빈 곳이 많아도 잡히게)
        let ix0 = x1, ix1 = x0;
        { const c0 = new Uint32Array(W); for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (L[y * W + x] < 215) c0[x]++;
          for (let x = x0; x < x1; x++) if (c0[x] >= 3) { if (x < ix0) ix0 = x; ix1 = x; } }
        if (ix1 <= ix0) { ix0 = x0; ix1 = x1 - 1; }
        const vb = Math.max(8, Math.round((ix1 - ix0) * 0.12)), minRun = Math.max(60, Math.round(H * 0.12));
        const LT = 215, gapTol = Math.max(4, Math.round(W * 0.008)); // 흐린 선 · 끊긴 선도 잡기
        const isDark = (x, y) => x >= 0 && x < W && y >= 0 && y < H && L[y * W + x] < LT;
        const near = (x, y) => isDark(x - 1, y) || isDark(x, y) || isDark(x + 1, y);
        const corner = (x, y, dir) => { // 끝점 근처에서 안쪽으로 '끊김 없이' 뻗은 가로줄 → 상자 (글자 줄은 글자 사이가 비어서 해당 안 됨)
            if (y - y0 <= 4 || y1 - 1 - y <= 4) return false; // 그림 위 · 아래 끝에 닿은 선은 잘린 단 구분선
            const len = Math.max(30, Math.round(W * 0.08));
            for (let dy = -4; dy <= 4; dy++) { let run = 0, gap = 0; for (let k = 2; k <= len + 2; k++) { if (isDark(x + dir * k, y + dy)) { run++; gap = 0; } else if (++gap > 1) break; } if (run >= len) return true; }
            return false;
        };
        const ends = [];
        const inkSpan = (x) => { // 이 세로줄 둘레(±6px)를 뺀 글자의 맨 위 · 맨 아래 줄
            let t = -1, b = -1;
            for (let y = y0; y < y1; y++) { let n = 0; for (let xx = x0; xx < x1; xx++) if ((xx < x - 6 || xx > x + 6) && L[y * W + xx] < 180) { if (++n >= 3) break; } if (n >= 3) { if (t < 0) t = y; b = y; } }
            return [t < 0 ? y0 : t, b < 0 ? y1 - 1 : b];
        };
        const spanCache = {}; const inkSpanC = (x) => spanCache[x] || (spanCache[x] = inkSpan(x));
        for (let x = Math.max(x0, ix0 - 2); x <= Math.min(x1 - 1, ix1 + 2); x++) {
            if (x > ix0 + vb && x < ix1 - vb) continue;
            const dir = x <= ix0 + vb ? 1 : -1; // 안쪽 방향
            let y = y0;
            while (y < y1) {
                if (!near(x, y)) { y++; continue; }
                const s0 = y; let e = y, n = 0, gap = 0;
                while (y < y1 && gap <= gapTol) { if (near(x, y)) { e = y; n++; gap = 0; } else gap++; y++; }
                const len = e - s0 + 1;
                y = e + 1;
                // 그림 위 · 아래 끝(또는 첫 글줄 · 마지막 글줄 높이)에 닿은 짧은 선 조각 (비스듬한 선의 끝부분 · 다음 단으로 이어진 상자 선)
                const minShort = Math.max(40, Math.round(H * 0.06));
                if (len < minShort) continue;
                let atEdge = s0 - y0 <= 4 || y1 - 1 - e <= 4;
                if (!atEdge && len < minRun) { const [tI, bI] = inkSpanC(x); atEdge = s0 <= tI + 6 || e >= bI - 6; }
                if (!(len >= minRun && n >= len * 0.6) && !((atEdge || PASS) && n >= len * 0.85)) continue;
                if (!PASS && (corner(x, s0, dir) || corner(x, e, dir))) continue;
                if (PASS) ends.push([x, s0, dir], [x, e, dir]);
                for (let yy = Math.max(0, s0 - 2); yy <= Math.min(H - 1, e + 2); yy++) for (let xx = Math.max(0, x - 3); xx <= Math.min(W - 1, x + 3); xx++) {
                    const q = yy * W + xx; if (L[q] < 235) { L[q] = 255; d[q * 4] = d[q * 4 + 1] = d[q * 4 + 2] = 255; }
                }
            }
        }
        // 지문: 지운 세로줄 끝에 붙은 상자 가로줄도 지움 (끊김 없이 길게 이어진 것만)
        if (PASS) {
            const hmin = Math.max(30, Math.round((ix1 - ix0) * 0.3));
            ends.forEach(([x, y, dir]) => {
                for (let yy = y - 5; yy <= y + 5; yy++) {
                    if (yy < 0 || yy >= H) continue;
                    let k = 1, last = 0, gap = 0, seen = false; // 세로줄 지우며 같이 지워진 모서리 다음부터
                    for (; ; k++) { const xx = x + dir * k; if (xx < 0 || xx >= W) break; if (isDark(xx, yy)) { last = k; gap = 0; seen = true; } else if (seen ? ++gap > 4 : k > 12) break; }
                    if (last < hmin) continue;
                    for (let y2 = Math.max(0, yy - 2); y2 <= Math.min(H - 1, yy + 2); y2++) // 선 두께만큼 위아래 같이
                        for (let k2 = 0; k2 <= last + 2; k2++) { const xx = x + dir * k2; if (xx < 0 || xx >= W) break; const q = y2 * W + xx; if (L[q] < 235) { L[q] = 255; d[q * 4] = d[q * 4 + 1] = d[q * 4 + 2] = 255; } }
                }
            });
        }
        // 지문: 위 · 아래 쪽에 남은 상자 가로줄 (위아래가 비어 있고 길게 이어진 줄. 밑줄은 바로 위에 글자가 있어 해당 안 됨.
        //       양 끝에 세로 선이 붙은 작은 상자([A] 표시 등)는 그대로)
        if (PASS) {
            const span = ix1 - ix0, band = Math.round((y1 - y0) * 0.25);
            const dk = (x, y) => x >= 0 && x < W && y >= 0 && y < H && L[y * W + x] < LT;
            for (let y = y0; y < y1; y++) {
                if (y > y0 + band && y < y1 - band) continue;
                let bs = -1, be = -1, cs = -1, last = -1, gap = 0;
                for (let x = x0; x < x1; x++) {
                    if (dk(x, y)) { if (cs < 0) cs = x; last = x; gap = 0; }
                    else if (cs >= 0 && ++gap > 4) { if (last - cs > be - bs) { bs = cs; be = last; } cs = -1; gap = 0; }
                }
                if (cs >= 0 && last - cs > be - bs) { bs = cs; be = last; }
                if (bs < 0 || be - bs < span * 0.5) continue;
                const busy = (yy) => { let n = 0; for (let x = bs; x <= be; x++) if (dk(x, yy)) n++; return n; };
                let above = 0, below = 0; for (let k = 4; k <= 8; k++) { above += busy(y - k); below += busy(y + k); }
                if (above > (be - bs) * 0.25 || below > (be - bs) * 0.25) continue; // 5줄 합으로 5% 넘게 글자가 있으면 밑줄 등
                const vert = (x) => { let up = 0, dn = 0; for (let k = 3; k <= 12; k++) { if (dk(x, y - k) || dk(x - 1, y - k) || dk(x + 1, y - k)) up++; if (dk(x, y + k) || dk(x - 1, y + k) || dk(x + 1, y + k)) dn++; } return up >= 9 || dn >= 9; };
                if (vert(bs) || vert(be)) continue;
                for (let yy = y - 2; yy <= y + 2; yy++) { if (yy < 0 || yy >= H) continue; for (let x = Math.max(0, bs - 2); x <= Math.min(W - 1, be + 2); x++) { const q = yy * W + x; if (L[q] < 235) { L[q] = 255; d[q * 4] = d[q * 4 + 1] = d[q * 4 + 2] = 255; } } }
            }
        }
        // 이 안에서 줄마다 진한 점 수 다시 세기
        const rr = new Uint32Array(H), cc = new Uint32Array(W);
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (L[y * W + x] < 180) { rr[y]++; cc[x]++; }
        const inkRow = (y) => rr[y] >= 3, inkCol = (x) => cc[x] >= 3;
        // 위 · 아래 얇은 조각: 두께 14px 이하 + 그 뒤 빈 줄 10px 이상 (위 · 아래 8% 안에서만)
        const band = (from, step, lim) => {
            let y = from; while (y !== lim && !inkRow(y)) y += step;
            const s0 = y; while (y !== lim && inkRow(y)) y += step;
            const th = Math.abs(y - s0); const g0 = y; while (y !== lim && !inkRow(y)) y += step;
            return (th > 0 && th <= 14 && Math.abs(y - g0) >= 10 && Math.abs(g0 - from) < H * 0.08) ? g0 : null;
        };
        const t = band(y0, 1, y1); if (t != null) y0 = t;
        const b = band(y1 - 1, -1, y0 - 1); if (b != null) y1 = b + 1;
        // 글자 테두리 상자 (작은 티끌 무시)
        let bx0 = x1, bx1 = x0, by0 = y1, by1 = y0;
        for (let y = y0; y < y1; y++) if (inkRow(y)) { if (y < by0) by0 = y; by1 = y; }
        for (let x = x0; x < x1; x++) if (inkCol(x)) { if (x < bx0) bx0 = x; bx1 = x; }
        if (by1 <= by0 || bx1 <= bx0) return c;
        const pad = Math.max(14, Math.round(W * 0.02));
        const cx0 = Math.max(x0, bx0 - pad), cx1 = Math.min(x1, bx1 + pad + 1), cy0 = Math.max(y0, by0 - pad), cy1 = Math.min(y1, by1 + pad + 1);
        // 옅은 회색 → 흰색 (글자는 그대로)
        for (let p = 0, i = 0; p < W * H; p++, i += 4) if (L[p] > 205) { d[i] = d[i + 1] = d[i + 2] = 255; }
        g.putImageData(img, 0, 0);
        // 잘라 낸 바깥(선 · 조각)이 여백 안에 들어오지 않게 흰 바탕 위에 옮김
        const o = document.createElement('canvas'); o.width = cx1 - cx0; o.height = cy1 - cy0;
        const og = o.getContext('2d'); og.fillStyle = '#fff'; og.fillRect(0, 0, o.width, o.height);
        og.drawImage(c, cx0, cy0, o.width, o.height, 0, 0, o.width, o.height);
        return o;
    }
    // 그림 읽기: 저장소에서 파일로 받아(같은 출처) 그리기 → 브라우저 캐시 · CORS 때문에 정리가 건너뛰어지는 일 막기
    //   실패하면 서명 주소로 다시 시도
    function imgFrom(src, cors) {
        return new Promise(ok => { const im = new Image(); if (cors) im.crossOrigin = 'anonymous'; im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });
    }
    async function loadImg(path, url) {
        try {
            const { data } = await _supabase.storage.from(BUCKET).download(path);
            if (data) { const u = URL.createObjectURL(data); const im = await imgFrom(u, false); if (im) return im; }
        } catch (e) { }
        return url ? imgFrom(url, true) : null;
    }
    const trimCache = {};
    function trimmed(path, url, opt) {
        if (!url) return Promise.resolve(null);
        const tk = path + (opt && opt.pass ? '|p' : '');
        if (!trimCache[tk]) trimCache[tk] = new Promise(res => {
            loadImg(path, url).then(im => {
                if (!im) return res(url);
                try {
                    const c = document.createElement('canvas'); c.width = im.naturalWidth; c.height = im.naturalHeight;
                    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(im, 0, 0);
                    res(cleanCanvas(c, opt).toDataURL('image/jpeg', 0.88));
                } catch (e) { console.warn('[오답노트] 그림 정리 못 함', path, e); res(url); } // 그림 읽기가 막히면 원래 그림
            });
        });
        return trimCache[tk];
    }

    // 지문 그림 → 시험지처럼 두 단으로 고르게 (다시 저장할 필요 없음)
    //   1) 저장할 때의 조각 위치(parts)로 위아래로 이어진 조각을 나눔 → 조각마다 위아래 흰 여백 자르고 한 줄(띠)로 이음
    //   2) 띠를 같은 높이의 단으로 나눔 (자르는 곳은 줄 사이 빈 곳) → 한 그림에 2단씩
    //   3) 한 쪽에 안 들어갈 만큼 길면 그림을 여러 장으로 (지문 [18~21] (이어서))
    //   결과는 그림 주소 배열. 1단이 글씨가 더 크게 나오면 1단 그대로
    const sideCache = {};
    function passPic(row, url) {
        if (!url) return Promise.resolve([]);
        const parts = (row && row.parts) || [];
        const key = row.image_path + '|cols';
        if (sideCache[key]) return sideCache[key];
        const plain = () => trimmed(row.image_path, url, { pass: true }).then(u => u ? [u] : []);
        return (sideCache[key] = new Promise(res => {
            loadImg(row.image_path, url).then(im => {
                if (!im) return res(plain());
                try {
                    const W = im.naturalWidth, H = im.naturalHeight, GAP = 10; // crop.js 와 같은 조각 사이 간격
                    // 1) 조각 나누기
                    let pcs = [{ y: 0, w: W, h: H }];
                    if (parts.length >= 2) {
                        const maxw = Math.max(...parts.map(p => p.w)), sumH = parts.reduce((a, p) => a + p.h, 0);
                        const r = (H - GAP * (parts.length - 1)) * maxw / (W * sumH);
                        let y = 0;
                        pcs = parts.map(p => { const h = Math.round(W * p.h * r / maxw), o = { y, w: Math.min(W, Math.round(W * p.w / maxw)), h: Math.min(H - y, h) }; y += h + GAP; return o; });
                        if (pcs.some(o => o.h <= 0)) pcs = [{ y: 0, w: W, h: H }];
                    }
                    const src = document.createElement('canvas'); src.width = W; src.height = H;
                    const sg = src.getContext('2d'); sg.drawImage(im, 0, 0);
                    // 조각마다 깨끗하게 (가장자리 선 · 조각 · 얼룩 · 흰 여백)
                    const pcv = pcs.map(o => { const pc = document.createElement('canvas'); pc.width = o.w; pc.height = o.h; const pg = pc.getContext('2d'); pg.fillStyle = '#fff'; pg.fillRect(0, 0, o.w, o.h); pg.drawImage(src, 0, o.y, o.w, o.h, 0, 0, o.w, o.h); return cleanCanvas(pc, { pass: true }); }).filter(pc => pc.height > 8);
                    // 띠(한 줄로 이은 것)
                    // 조각마다 '글줄이 시작하는 왼쪽 위치'(가장 많은 줄의 시작점)를 맞춰서 이음 → 상자 안쪽 글과 다음 단 글이 엇나가지 않게
                    const leftOf = pc => {
                        const w = pc.width, h = pc.height, dd = pc.getContext('2d').getImageData(0, 0, w, h).data, hist = {};
                        for (let y = 0; y < h; y += 2) { for (let x = 0; x < w * 0.5; x++) { const i = (y * w + x) * 4; if (dd[i] * .299 + dd[i + 1] * .587 + dd[i + 2] * .114 < 150) { const b = Math.round(x / 4); hist[b] = (hist[b] || 0) + 1; break; } } }
                        let best = 0, bv = -1; for (const k in hist) { const v = (hist[k] || 0) + (hist[+k - 1] || 0) + (hist[+k + 1] || 0); if (v > bv) { bv = v; best = +k; } }
                        return bv > 0 ? best * 4 : 0;
                    };
                    const lefts = pcv.map(leftOf), lmax = Math.max(...lefts), offs = lefts.map(l => Math.min(lmax - l, 80));
                    const SG = 14, Wc = Math.max(...pcv.map((pc, k) => pc.width + offs[k]));
                    const total = pcv.reduce((a, pc) => a + pc.height, 0) + SG * (pcv.length - 1);
                    const strip = document.createElement('canvas'); strip.width = Wc; strip.height = total;
                    const tg = strip.getContext('2d'); tg.fillStyle = '#fff'; tg.fillRect(0, 0, Wc, total);
                    let ty = 0; pcv.forEach((pc, k) => { tg.drawImage(pc, offs[k], ty); ty += pc.height + SG; });
                    // 1단 / 2단 고르기: 글씨가 더 크게 나오는 쪽
                    //   - A4 폭(703px)으로 놓았을 때 쪽 3분의 2(약 670px) 안이면 1단
                    //   - 1단을 한 쪽 높이(약 900px)에 맞춰도 2단 한 단 폭(약 336px)의 90% 이상으로 나오면 1단 (한 단짜리 [1~3] 등, 시험지 한 단처럼)
                    //   - 그 밖(더 긴 지문)은 2단
                    const w1 = Math.min(Wc, 703), oneScale = Math.min(w1 / Wc, 900 / total);
                    if (total * w1 / Wc <= 670 || oneScale * Wc >= 300) return res(parts.length >= 2 ? [strip.toDataURL('image/jpeg', 0.9)] : plain());
                    const td = tg.getImageData(0, 0, Wc, total).data;
                    const blank = (y) => { let n = 0; for (let x = 0; x < Wc; x += 2) { const i = (y * Wc + x) * 4; if (td[i] < 170) n++; } return n < 2; };
                    // 2) 단 나누기: A4 한 쪽에 2단(단 폭 약 89mm, 그림 높이 최대 250mm) → 한 단 최대 높이 = 폭 × 2.8
                    //    조금 넘치면(85% 크기까지 줄이면 들어가면) 한 쪽 2단으로 맞춤, 그보다 길 때만 '(이어서)'
                    const maxCol = Wc * 2.8;
                    const nCols = total <= 2 * maxCol / 0.85 ? 2 : Math.max(2, Math.ceil(total / maxCol));
                    const colH = total / nCols;
                    const cuts = [0];
                    for (let k = 1; k < nCols; k++) {
                        const t = Math.round(k * colH), win = Math.round(colH * 0.12);
                        let best = -1;
                        for (let dlt = 0; dlt <= win && best < 0; dlt++) { // 목표 높이에서 가장 가까운 줄 사이 빈 곳
                            if (t - dlt > cuts[cuts.length - 1] + 20 && blank(t - dlt)) best = t - dlt;
                            else if (t + dlt < total - 20 && blank(t + dlt)) best = t + dlt;
                        }
                        cuts.push(best < 0 ? t : best);
                    }
                    cuts.push(total);
                    const cols = []; for (let k = 0; k < nCols; k++) cols.push({ y: cuts[k], h: cuts[k + 1] - cuts[k] });
                    // 3) 2단씩 한 장
                    const SP = 30, out = [];
                    for (let k = 0; k < cols.length; k += 2) {
                        const pair = cols.slice(k, k + 2), h = Math.max(...pair.map(c => c.h));
                        const c = document.createElement('canvas'); c.width = Wc * 2 + SP; c.height = h;
                        const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, h);
                        pair.forEach((col, j) => g.drawImage(strip, 0, col.y, Wc, col.h, j * (Wc + SP), 0, Wc, col.h));
                        if (pair.length > 1) { g.fillStyle = '#d5d8dc'; g.fillRect(Wc + SP / 2 - 1, 0, 2, h); }
                        out.push(c.toDataURL('image/jpeg', 0.9));
                    }
                    res(out);
                } catch (e) { console.warn('[오답노트] 지문 정리 못 함', row.image_path, e); res(plain()); } // 그림 읽기가 막히면 원래 그림
            });
        }));
    }

    // ── 스타일 · 화면 ──
    const css = `
.wn-pic{border:1px solid #2b5cd6;background:#eef3ff;color:#2b5cd6;border-radius:6px;padding:1px 5px;font-weight:bold;font-size:12px;cursor:pointer;white-space:nowrap}
#wn-pop{position:fixed;inset:0;z-index:10001;background:rgba(20,25,30,.6);display:none;align-items:center;justify-content:center;padding:20px}
#wn-pop.on{display:flex}
#wn-pop .box{background:#fff;border-radius:12px;padding:14px;max-width:min(920px,96vw);max-height:92vh;overflow:auto;box-shadow:0 10px 40px rgba(0,0,0,.3)}
#wn-pop .box img{max-width:100%;display:block;margin-top:8px;border:1px solid #e3e7ec;padding:18px 22px;background:#fff;box-sizing:border-box}
#wn-modal{position:fixed;inset:0;z-index:9998;background:#eef1f5;display:none;flex-direction:column;font-family:Pretendard,system-ui,sans-serif;color:#1b2430}
#wn-modal.on{display:flex}
.wn-top{display:flex;align-items:center;gap:10px;padding:10px 16px;background:#1e272e;color:#fff}
.wn-top b{font-size:17px}.wn-top .x{margin-left:auto;background:none;border:none;color:#fff;font-size:26px;cursor:pointer;min-width:44px;min-height:40px}
.wn-bar{display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:8px 16px;background:#fff;border-bottom:1px solid #d8dee6;font-size:14px}
.wn-bar select,.wn-bar input[type=search]{font:15px inherit;padding:7px 9px;border:1px solid #cfd6df;border-radius:8px;min-height:38px;background:#fff;color:#1b2430}
.wn-bar label{white-space:nowrap}
.wn-btn{border:1px solid #cfd6df;background:#fff;color:#1b2430;border-radius:8px;padding:8px 12px;font:600 14px inherit;cursor:pointer;min-height:38px}
.wn-btn.pri{background:#2b5cd6;border-color:#2b5cd6;color:#fff}.wn-btn:disabled{opacity:.45}
.wn-main{flex:1;display:grid;grid-template-columns:250px minmax(0,1fr);gap:12px;padding:12px 16px;min-height:0}
.wn-list{overflow:auto;background:#fff;border:1px solid #d8dee6;border-radius:10px;padding:6px}
.wn-st{display:flex;align-items:center;gap:8px;padding:7px 6px;border-radius:8px;cursor:pointer;font-size:14px;border:2px solid transparent}
.wn-st:hover{background:#f3f6fa}.wn-st.on{border-color:#2b5cd6}
.wn-st small{color:#7f8c8d;margin-left:auto;font-size:12px}
.wn-view{overflow:auto;padding-bottom:30px}
#wn-msg{padding:4px 16px 8px;font-size:13px;color:#5d6b7a;min-height:20px}
.wn-sheet{background:#fff;color:#1b2430;width:min(794px,100%);margin:0 auto 18px;padding:30px 34px;border-radius:4px;box-shadow:0 4px 20px rgba(0,0,0,.12)}
.wn-head{display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap;border-bottom:3px solid #1b2430;padding-bottom:8px}
.wn-head h2{margin:0;font-size:24px;line-height:1.15}
.wn-head .meta{font-size:13px;color:#5d6b7a;text-align:right}
.wn-sum{display:none}
.wn-sum div{border:1px solid #d8dee6;border-radius:8px;padding:7px 10px;font-size:12px;color:#5d6b7a}
.wn-sum b{display:block;font-size:20px;color:#1b2430;line-height:1.25}
.wn-sum .bad b{color:#d63a2b}
.wn-sec{margin:16px 0 4px;font-size:16px;font-weight:800;border-left:5px solid #2b5cd6;padding-left:8px;break-after:avoid;page-break-after:avoid}
.wn-sec small{font-weight:500;color:#7f8c8d;font-size:12px;margin-left:6px}
.wn-q{border:1px solid #cfd6df;border-radius:8px;padding:8px 10px;margin-top:8px;break-inside:avoid;page-break-inside:avoid}
.wn-qt{display:flex;flex-wrap:wrap;gap:3px 8px;align-items:center;margin-bottom:6px;font-size:12.5px;color:#46566a}
.wn-qt .no{font-size:17px;font-weight:900;color:#1b2430}
.wn-qt .my{color:#d63a2b;font-weight:700}.wn-qt .key{color:#14965a;font-weight:700}
.wn-tag{background:#eef3ff;color:#2b4aa0;border-radius:5px;padding:1px 6px;font-size:11.5px;font-weight:600}
.wn-hot{background:#fdecea;color:#c0392b;border-radius:5px;padding:1px 6px;font-size:11.5px;font-weight:700}
.wn-qb{display:grid;grid-template-columns:minmax(0,58fr) minmax(0,42fr);gap:10px;align-items:stretch}
.wn-qb img{width:100%;display:block;mix-blend-mode:multiply}
.wn-solve{border:1.5px dashed #c5ccd6;border-radius:6px;min-height:110px;position:relative}
.wn-solve::before{content:'풀이';position:absolute;top:4px;left:8px;font-size:11px;color:#a3adb8}
.wn-noimg{border:1px dashed #d8dee6;border-radius:6px;padding:10px;font-size:12px;color:#8a96a3;text-align:center}
.wn-info{font-size:12px;color:#5d6b7a}
.wn-info .row{display:flex;gap:10px;align-items:baseline;margin-bottom:4px}
.wn-info .row b{font-size:20px;font-weight:600}
.wn-hd{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:3px;font-size:11.5px;text-align:center;margin-top:4px}
.wn-hd div{border:1px solid #e3e7ec;border-radius:5px;padding:2px 1px}
.wn-hd div i{display:block;height:5px;border-radius:3px;background:#c5ccd6;margin-top:2px}
.wn-hd .k{border-color:#14965a;color:#14965a;font-weight:700}.wn-hd .k i{background:#14965a}
.wn-hd .m{border-color:#d63a2b;color:#d63a2b;font-weight:700}.wn-hd .m i{background:#d63a2b}
.wn-line{display:flex;flex-wrap:wrap;gap:4px 14px;font-size:12px;color:#46566a;margin:8px 0 2px}
.wn-line b{color:#1b2430}.wn-line .bad{color:#d63a2b}
.wn-keys{display:grid;grid-template-columns:repeat(auto-fill,minmax(92px,1fr));gap:4px;font-size:12.5px;margin-top:6px}
.wn-keys div{border:1px solid #e3e7ec;border-radius:5px;padding:3px 6px;display:flex;justify-content:space-between;gap:4px}
.wn-keys b{color:#14965a}
.wn-sheet,.wn-sheet *{-webkit-print-color-adjust:exact;print-color-adjust:exact}
.wn-pass{border:1.5px solid #c9b3d6;border-radius:8px;padding:6px 8px;margin-top:10px;break-inside:avoid;page-break-inside:avoid;background:#fcfaff}
.wn-pass .t{font-size:13px;font-weight:800;color:#7d3c98;margin-bottom:4px}
.wn-pass .t small{font-weight:500;color:#8a96a3;margin-left:8px;font-size:11.5px}
.wn-pass img{mix-blend-mode:multiply;display:block;max-width:100%;max-height:250mm;width:auto;margin:0 auto}
@media print{.wn-pass img{max-height:250mm}}
.wn-qb.stu{grid-template-columns:minmax(0,55fr) minmax(0,45fr);gap:10px}
.wn-im img{mix-blend-mode:multiply;width:auto;max-width:100%;margin:0 auto}
.wn-rt{display:flex;flex-direction:column;border:1.5px dashed #c5ccd6;border-radius:6px;padding:4px 8px 6px;min-height:150px}
.wn-rt .wn-solve{flex:1;border:none;min-height:60px}
.wn-solve[data-l]::before{content:attr(data-l)}
.wn-f0{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:5px;font-size:11px}
.wn-f0 .wn-ln{min-height:20px}
.wn-big{display:none}
.wn-one .wn-big{display:block;margin-top:14px;font-size:13px;color:#46566a}
.wn-one .wn-f0,.wn-one .wn-f1{display:none}
.wn-one .wn-lite .wn-big{display:none}.wn-one .wn-lite .wn-f0{display:grid}.wn-one .wn-lite .wn-f1{display:flex}
.wn-rt .wn-big{margin-top:10px;border-top:1px dotted #c5ccd6;padding-top:2px}
.wn-rt .wn-big .re{gap:10px;flex-wrap:wrap;font-size:12.5px}
.wn-big .wn-lab{font-size:13px;font-weight:700;color:#1b2430;margin-top:12px}
.wn-big .wn-ln{min-height:30px;font-size:13px}
.wn-big .ck{display:flex;flex-wrap:wrap;gap:6px 16px;margin-top:6px;font-size:13.5px}
.wn-big .re{display:flex;gap:18px;margin-top:6px;font-size:13.5px}
.wn-big .re u{text-decoration:none;border-bottom:1px solid #c5ccd6;color:#a3adb8;padding:0 6px;margin-left:4px}
.wn-f1{display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 14px;font-size:11px;color:#46566a;margin-top:5px;border-top:1px dotted #d8dee6;padding-top:4px}
.wn-f1 .g{white-space:nowrap}.wn-f1 b{color:#1b2430;margin-right:5px}.wn-f1 i{font-style:normal;color:#7f8c8d;margin-left:4px}
.wn-f1 u{text-decoration:none;border-bottom:1px solid #c5ccd6;color:#a3adb8;padding:0 3px;margin-right:4px}
@media print{.wn-im img{max-height:235mm}.wn-hint{display:none!important}}
.wn-q.star{border:2px solid #f0b429;background:#fffdf5}
.wn-star{background:#fff3c4;color:#8a5a00;border-radius:5px;padding:1px 6px;font-size:11.5px;font-weight:800}
.wn-conf{background:#e8f4fd;color:#1f6fb2;border-radius:5px;padding:1px 6px;font-size:11.5px;font-weight:700}
.wn-x{margin-left:auto;border:1px solid #e3b1ab;background:#fff;color:#c0392b;border-radius:6px;font-size:11px;padding:1px 8px;cursor:pointer}
.wn-ebar{background:#f3f6fa;border:1px dashed #9fb0c6;border-radius:8px;padding:8px 10px;font-size:13px;margin-bottom:10px;line-height:2}
.wn-ebar select,.wn-ebar input{font:14px inherit;padding:4px 6px;border:1px solid #cfd6df;border-radius:6px}
.wn-box{border:1.5px dashed #c5ccd6;border-radius:6px;padding:6px 8px}
.wn-lab{font-size:11px;color:#7f8c8d;margin-top:4px}
.wn-ln{border-bottom:1px solid #c5ccd6;min-height:24px;font-size:11.5px;color:#7f8c8d;display:flex;align-items:flex-end;gap:6px;padding-bottom:2px}
.wn-ln span{color:#46566a;font-weight:600;white-space:nowrap}
.wn-two{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:4px}
.wn-voc{width:100%;border-collapse:collapse;margin-top:2px}
.wn-voc td{border-bottom:1px solid #c5ccd6;height:23px}.wn-voc td:first-child{width:50%;border-right:1px solid #e3e7ec}
.wn-why{display:flex;flex-wrap:wrap;gap:3px 12px;font-size:12px;color:#46566a;margin-top:7px;align-items:center}
.wn-why b,.wn-re b{color:#1b2430;font-size:12px}
.wn-why .sep{margin-left:6px;color:#7f8c8d}
.wn-re{display:flex;flex-wrap:wrap;gap:3px 16px;font-size:12px;color:#46566a;margin-top:4px;align-items:center}
.wn-re i{font-style:normal;border-bottom:1px solid #c5ccd6;padding:0 6px;margin-left:4px;color:#a3adb8}
.wn-done{margin-top:14px;border:1.5px solid #1b2430;border-radius:8px;padding:8px 12px;font-size:13px;font-weight:700;display:flex;flex-wrap:wrap;gap:6px 24px;break-inside:avoid}
.wn-done span{font-weight:500}
@media print{.wn-edit{display:none!important}}
.wn-foot{margin-top:10px;font-size:10px;color:#8a96a3;text-align:center}
@media screen and (max-width:820px){body:not(.wn-measure) .wn-main{grid-template-columns:minmax(0,1fr)}.wn-list{max-height:30vh}body:not(.wn-measure) .wn-qb{grid-template-columns:minmax(0,1fr)}}
body.wn-measure .wn-sheet{width:210mm!important;max-width:none!important;padding:0 12mm!important;box-sizing:border-box;box-shadow:none;margin:0}
body.wn-measure .wn-edit{display:none!important}
.wn-page{box-sizing:border-box}
@media print{
  body.wn-printing{padding:0!important;margin:0!important}
  body.wn-printing > *:not(#wn-modal){display:none!important}
  body.wn-printing #wn-modal{position:static;display:block;background:#fff}
  body.wn-printing .wn-top,body.wn-printing .wn-bar,body.wn-printing .wn-list,body.wn-printing #wn-msg{display:none!important}
  body.wn-printing .wn-main{display:block;padding:0}
  body.wn-printing .wn-view{overflow:visible}
  body.wn-printing .wn-sheet{box-shadow:none;width:auto;margin:0;padding:11mm 12mm;border-radius:0;break-after:page;page-break-after:always;-webkit-box-decoration-break:clone;box-decoration-break:clone}
  body.wn-printing .wn-sheet:last-child{break-after:auto;page-break-after:auto}
  body.wn-printing .wn-sheet.wn-pgd{padding:0}
  body.wn-printing .wn-page{padding:11mm 12mm;break-after:page;page-break-after:always;overflow:hidden}
  body.wn-printing .wn-page:last-child{break-after:auto;page-break-after:auto}
  body.wn-printing .wn-page > :first-child{margin-top:0}
  @page{size:A4;margin:0}
}`;
    const html = `
<div id="wn-pop" onclick="if(event.target===this)this.classList.remove('on')"><div class="box"><div style="display:flex;align-items:center;gap:8px"><b id="wn-pop-t"></b><button class="wn-btn" style="margin-left:auto" onclick="document.getElementById('wn-pop').classList.remove('on')">닫기</button></div><div id="wn-pop-b"></div></div></div>
<div id="wn-modal" role="dialog" aria-label="오답노트">
  <div class="wn-top"><b>📝 오답노트</b><span style="font-size:12px;opacity:.75">학생 이름 · 성적 · 시험지가 들어가요. 인쇄물은 배부 후 남은 것 파쇄</span><button class="x" onclick="__wnClose()" title="닫기">×</button></div>
  <div class="wn-bar">
    시험 <select id="wn-exam" onchange="__wnExam()"></select>
    담임 <select id="wn-teacher" onchange="__wnList()"></select>
    <input type="search" id="wn-q" placeholder="이름 찾기" oninput="__wnList()" style="width:120px">
    <span style="width:1px;height:28px;background:#d8dee6"></span>
    분포 <select id="wn-dist" onchange="__wnRender()" title="①~⑤ 비율을 누구 기준으로 셀지"><option value="all">전체 응시자</option><option value="mine">이 담임 반</option></select>
    과목 <select id="wn-subj" onchange="__wnRender()"><option value="">전체</option><option>국어</option><option>수학</option><option>영어</option><option>한국사</option><option>탐구</option></select>
    인쇄 <select id="wn-mode" onchange="__wnRender()" title="학생용: 정답은 맨 끝 정답표 / 상담용: 정답 · 정답률 · 분포 모두"><option value="stu">학생용</option><option value="cns">상담용</option></select>
    <label><input type="checkbox" id="wn-noimg" onchange="__wnRender()"> 그림 있는 문항만</label>
    <label title="학생용 인쇄에서 문항마다 새 쪽 (풀이 칸이 쪽 끝까지, 종이는 더 많이 들어요)"><input type="checkbox" id="wn-one"> 한 쪽에 1문제</label>
    <span style="width:1px;height:28px;background:#d8dee6"></span>
    <button class="wn-btn" onclick="__wnPrint(false)">🖨 이 학생 인쇄</button>
    <button class="wn-btn pri" onclick="__wnPrint(true)">🖨 체크한 학생 한꺼번에</button>
  </div>
  <div class="wn-main">
    <div class="wn-list" id="wn-list"></div>
    <div class="wn-view" id="wn-view"><div style="padding:60px 20px;text-align:center;color:#5d6b7a">왼쪽에서 학생을 고르면 오답노트가 나와요.</div></div>
  </div>
  <div id="wn-msg"></div>
  <div class="wn-hint" style="padding:0 16px 8px;font-size:12px;color:#8a96a3">인쇄물 위아래에 날짜 · 주소가 찍히면: 인쇄 창 [설정 더보기] → '머리글과 바닥글' 체크 해제</div>
</div>`;

    function mount() {
        if ($('wn-modal')) return;
        const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
        document.body.insertAdjacentHTML('beforeend', html);
        const top = document.querySelector('#admin-content .header-top');
        if (top && !$('wn-open')) {
            const b = document.createElement('button');
            b.id = 'wn-open'; b.textContent = '📝 오답노트'; b.onclick = () => window.__wnOpen();
            b.style.cssText = 'margin-left:auto;margin-right:8px;background:#fff;color:#14965a;border:1px solid #14965a;padding:7px 12px;border-radius:8px;font-weight:bold;cursor:pointer';
            const crop = $('qc-open');
            if (crop) { crop.style.marginLeft = '0'; top.insertBefore(b, crop); } else top.insertBefore(b, top.querySelector('.btn-logout'));
        }
        document.addEventListener('keydown', e => { if (e.key === 'Escape') $('wn-pop').classList.remove('on'); });
        window.addEventListener('afterprint', () => document.body.classList.remove('wn-printing'));
    }
    const msg = (t) => { const m = $('wn-msg'); if (m) m.textContent = t || ''; };

    // ── ② 정오표: 그림 있는 문항 번호에 🖼 ──
    let errShown = []; // 🖼 를 붙인 정오표 (자르기 저장 후 다시 붙이려고)
    function hookErrata() {
        const orig = window.__fillAnsCells;
        if (typeof orig !== 'function' || orig.__wn) return;
        const wrapped = function (container, info) {
            const p = orig.apply(this, arguments);
            if (info && info.exam) { errShown.push({ container, exam: info.exam }); errShown = errShown.filter(x => x.container.isConnected).slice(-20); }
            markPics(container, info && info.exam).catch(e => console.warn('문항 그림 표시 실패(무시):', e));
            return p;
        };
        wrapped.__wn = true;
        window.__fillAnsCells = wrapped;
    }
    async function markPics(container, exam) {
        if (!exam) return;
        const [rows, prow] = await Promise.all([getCrops(exam), getPassages(exam)]);
        if ((!rows.length && !prow.length) || !container.isConnected) return;
        const all = [];
        container.querySelectorAll('td.ans-my').forEach(td => {
            const tr = td.parentElement, cell = tr && tr.cells[1];
            const q = Number(td.dataset.q), sec = td.dataset.sec;
            const c = findCrop(rows, sec, q), ps = findPass(prow, sec, q);
            if (!cell || (!c && !ps) || cell.querySelector('.wn-pic')) return;
            cell.innerHTML = `<button class="wn-pic" title="${q}번 ${ps ? '지문 · ' : ''}문항 그림 보기">${q} 🖼</button>`;
            const items = [];
            if (ps) items.push({ path: ps.image_path, label: `지문 [${ps.q_from}~${ps.q_to}]`, row: ps });
            if (c) items.push({ path: c.image_path, label: `${q}번 문항` });
            const btn = cell.querySelector('button');
            btn.onclick = (e) => { e.stopPropagation(); showPic(items, `${exam} · ${cropSubj(sec, q)} ${q}번`); };
            // 마우스를 올리거나 누르기 시작하면 미리 불러오기 → 누르면 바로 뜸
            const warm = () => { items.forEach(i => { const u = urlCache[i.path]; if (u) picOf(i, u.url); }); };
            btn.addEventListener('mouseenter', warm); btn.addEventListener('touchstart', warm, { passive: true });
            all.push(...items.map(i => i.path));
        });
        signUrls(all); // 그림 주소는 한 번에 미리 받아 둠 (그림 파일은 받지 않음)
    }
    const picOf = (i, url) => i.row ? passPic(i.row, url) : trimmed(i.path, url);
    async function showPic(items, title) {
        if (typeof items === 'string') items = [{ path: items, label: '' }];
        mount();
        $('wn-pop-t').textContent = title;
        $('wn-pop-b').innerHTML = '<div style="padding:30px;color:#7f8c8d">불러오는 중…</div>';
        $('wn-pop').classList.add('on');
        const urls = await signUrls(items.map(i => i.path));
        if (items.every(i => trimCache[i.path] || sideCache[i.path + '|cols'])) $('wn-pop-b').innerHTML = ''; // 미리 불러온 그림이면 '불러오는 중' 생략
        await Promise.all(items.map(async i => { if (urls[i.path]) urls[i.path] = await picOf(i, urls[i.path]); })); // 아래 흰 여백 잘라서
        $('wn-pop-b').innerHTML = items.map(i => urls[i.path]
            ? `${items.length > 1 ? `<div style="margin-top:10px;font-size:13px;font-weight:700;color:${/지문/.test(i.label) ? '#7d3c98' : '#2b5cd6'}">${esc(i.label)}</div>` : ''}${[].concat(urls[i.path]).map(u => `<img src="${esc(u)}" alt="${esc(i.label || title)}">`).join('')}`
            : `<div style="padding:20px;color:#e74c3c">${esc(i.label)} 그림을 불러오지 못했어요 (새로고침 후 다시)</div>`).join('');
    }
    window.__wnShowPic = showPic;

    // ── ① 오답노트 ──
    const W = { exam: '', roster: [], cur: null, notes: {}, seq: 0, edit: {} };

    window.__wnOpen = async function () {
        mount(); hookErrata();
        $('wn-modal').classList.add('on');
        msg('시험 목록 불러오는 중…');
        try {
            const list = await window.__loadAnsList();
            const exams = Object.keys(list.exams || {});
            if (!exams.length) { $('wn-exam').innerHTML = '<option value="">답안 자료가 있는 시험이 없어요</option>'; msg('답안 · 정답이 올라온 시험만 오답노트를 만들 수 있어요.'); return; }
            const prev = W.exam || $('wn-exam').value;
            $('wn-exam').innerHTML = exams.map(e => `<option value="${esc(e)}">${esc(e)}</option>`).join('');
            $('wn-exam').value = exams.includes(prev) ? prev : exams[exams.length - 1];
            await window.__wnExam();
        } catch (e) { msg('시험 목록을 불러오지 못했어요: ' + (e.message || e)); }
    };
    window.__wnClose = () => $('wn-modal').classList.remove('on');

    // 이 시험을 본 학생 중 명렬에 보이는 학생(= 담임 반, super · admin_4F 는 전체)
    window.__wnExam = async function () {
        const exam = $('wn-exam').value; W.exam = exam; W.notes = {}; W.cur = null; W.edit = {};
        if (!exam) return;
        msg('학생 목록 불러오는 중…');
        try {
            const [sc, names] = await Promise.all([
                window.__fetchAllPages(opts => _supabase.from('mock_scores').select('student_id,class_group,kor_choice,math_choice,tam1_name,tam2_name', opts).eq('exam_label', exam).order('student_id', { ascending: true }), 'mock_scores(오답노트)'),
                window.__loadStudentNames(),
            ]);
            if (sc.error) throw sc.error;
            const seen = new Set();
            W.roster = (sc.data || []).map(r => ({ ...r, sid: String(r.student_id || '').trim() }))
                .filter(r => r.sid && names[r.sid] && !seen.has(r.sid) && seen.add(r.sid))
                .map(r => ({ ...r, name: names[r.sid].name, teacher: names[r.sid].teacher_name || '', seat: names[r.sid].seat_no || '', cls: names[r.sid].class_name || r.class_group || '' }))
                .sort((a, b) => String(a.name).localeCompare(String(b.name), 'ko'));
            const teachers = [...new Set(W.roster.map(r => r.teacher).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ko'));
            const me = myName(), prevT = $('wn-teacher').value;
            $('wn-teacher').innerHTML = (teachers.length > 1 ? '<option value="">전체</option>' : '') + teachers.map(t => `<option value="${esc(t)}">${esc(t)}</option>`).join('');
            $('wn-teacher').value = teachers.includes(prevT) ? prevT : teachers.includes(me) ? me : (teachers.length > 1 ? '' : teachers[0] || '');
            window.__wnList();
            msg(`${exam}: 학생 ${W.roster.length}명 (명렬에서 볼 수 있는 학생만)`);
        } catch (e) { msg('학생 목록을 불러오지 못했어요: ' + (e.message || e)); }
    };

    const shown = () => {
        const t = $('wn-teacher').value, q = $('wn-q').value.trim();
        return W.roster.filter(r => (!t || r.teacher === t) && (!q || String(r.name).includes(q)));
    };
    window.__wnList = function () {
        const list = shown();
        $('wn-list').innerHTML = `<div style="display:flex;gap:6px;align-items:center;padding:4px 6px 8px;font-size:13px"><label><input type="checkbox" id="wn-all" onchange="document.querySelectorAll('.wn-chk').forEach(c=>c.checked=this.checked)"> 모두</label><span style="margin-left:auto;color:#7f8c8d">${list.length}명</span></div>` +
            (list.length ? list.map(r => `<div class="wn-st ${W.cur === r.sid ? 'on' : ''}" onclick="__wnPick('${esc(r.sid)}')"><input type="checkbox" class="wn-chk" value="${esc(r.sid)}" onclick="event.stopPropagation()"><span>${esc(r.name)}</span><small>${esc(r.cls)}</small></div>`).join('')
                : '<div style="padding:20px;color:#7f8c8d;font-size:13px;text-align:center">학생이 없어요</div>');
    };
    window.__wnPick = async function (sid) {
        W.cur = sid; window.__wnList();
        await window.__wnRender();
    };

    // 분포 (전체 = 정오표와 같은 캐시, 이 담임 반 = p_teacher)
    const distT = {};
    function getDist(exam, sub, teacher) {
        if (!teacher) return window.__ansGetDist(exam, sub).catch(() => null);
        const ck = exam + '|' + sub + '|' + teacher;
        if (!distT[ck]) distT[ck] = _supabase.rpc('mock_answer_dist', { p_exam: exam, p_subject: sub, p_teacher: teacher })
            .then(r => { if (r.error) throw r.error; return r.data || []; }).catch(e => { delete distT[ck]; console.warn(e); return null; });
        return distT[ck];
    }
    const secOf = (S, q) => {
        const s = String(S).replace(/\s/g, '');
        if (s.startsWith('국어') && q <= 34) return '국어공통';
        if (s.startsWith('수학') && q <= 22) return '수학공통';
        return window.__ansSubjKey(s);
    };
    const SEC_ORDER = (sec) => sec === '국어공통' ? 0 : ['화법과작문', '언어와매체'].includes(sec) ? 1 : sec === '수학공통' ? 2 : ['미적분', '확률과통계', '기하'].includes(sec) ? 3 : sec === '영어' ? 4 : sec === '한국사' ? 5 : 6;
    const SEC_NAME = (sec) => sec === '국어공통' ? '국어 공통' : sec === '수학공통' ? '수학 공통' : sec;

    // 문항 · 지문 그림 (서명 주소 → 여백 자르기). 더한 문항은 그때그때
    async function loadImgs(items) {
        const need = items.filter(w => w.img === undefined);
        if (!need.length) return;
        const urls = await signUrls(need.filter(w => w.crop).map(w => w.crop.image_path).concat(need.filter(w => w.pass).map(w => w.pass.image_path)));
        await Promise.all(need.map(async w => {
            w.img = w.crop ? await trimmed(w.crop.image_path, urls[w.crop.image_path]) : null;
            w.passImg = w.pass ? await passPic(w.pass, urls[w.pass.image_path]) : null;
        }));
    }
    // 한 학생의 틀린 문항 모으기
    async function buildNote(exam, st, teacherForDist) {
        const list = await window.__loadAnsList();
        const subjects = Object.keys(list.exams[exam] || {});
        const keyId = window.__ansMatchKey(exam, Object.keys(list.keys || {}));
        const [keyRows, mineRows, crops, qi, prow] = await Promise.all([
            window.__ansGetKey(keyId), window.__ansGetMine(exam, st.sid), getCrops(exam),
            window.__getQInfo ? window.__getQInfo(exam).catch(() => null) : null, getPassages(exam),
        ]);
        // 출제 영역 (과목 키 → 번호 → 정보)
        const info = {};
        ((qi && qi.data) || []).forEach(r => {
            const k = sk(r.subject), n = parseInt(String(r.question_num).replace(/[^0-9]/g, ''), 10);
            if (!k || isNaN(n)) return;
            (info[k] = info[k] || {})[n] = r;
        });
        const infoFor = (sec, q) => {
            const keys = sec === '수학공통' ? ['수학1', '수학2', '수학', '수학공통', '공통'] : sec === '국어공통' ? ['국어', '국어공통', '공통'] : [sec];
            for (const k of keys) if (info[k] && info[k][q]) return info[k][q];
            return null;
        };
        const mineBy = {};
        (mineRows || []).forEach(r => { (mineBy[r.subject] = mineBy[r.subject] || {})[Number(r.q)] = window.__ansRaw(r.ans); });
        const wrong = [], all = [];
        let total = 0, lost = 0, answered = 0;
        Object.keys(mineBy).forEach(S => {
            const key = window.__ansKeyFor(S, keyRows || []);
            Object.keys(key).map(Number).sort((a, b) => a - b).forEach(q => {
                const k = key[q].ans, pt = Number(key[q].pt) || 0, sec = secOf(S, q);
                if (!k) return;
                const subj = window.__ansIsSubj(sec, q, k);
                const raw = mineBy[S][q] || '';
                const my = subj ? raw : (/^[1-5]$/.test(raw) ? raw : (raw ? window.__ansNorm(raw) : ''));
                total += pt; answered++;
                const it = { S, q, sec, key: S + '|' + q, k: String(k), my, pt, subj, info: infoFor(sec, q), crop: findCrop(crops, S, q), pass: findPass(prow || [], S, q), ok: my === String(k) };
                all.push(it);
                if (it.ok) return;
                lost += pt;
                wrong.push(it);
            });
        });
        // 분포 · 정답률
        const secs = [...new Set(all.map(w => w.sec))];
        const sums = {};
        await Promise.all(secs.map(async sec => {
            const subs = window.__ansSubsFor(subjects, sec);
            const rows = await Promise.all(subs.map(s => getDist(exam, s, teacherForDist)));
            const sum = {}; let hidden = false;
            rows.forEach(rs => {
                if (!rs) return;
                if (rs.length <= 1) { hidden = true; return; }
                rs.filter(x => Number(x.q) > 0).forEach(x => {
                    const a = sum[Number(x.q)] = sum[Number(x.q)] || { n: 0, c: [0, 0, 0, 0, 0] };
                    a.n += Number(x.n) || 0;
                    for (let i = 1; i <= 5; i++) a.c[i - 1] += Number(x['c' + i]) || 0;
                });
            });
            const sq = all.filter(w => w.sec === sec && w.subj).map(w => w.q);
            const vals = {};
            if (sq.length && !teacherForDist) {
                const got = await Promise.all(subs.map(s => window.__ansGetVals(exam, s, [...new Set(sq)].sort((a, b) => a - b))));
                got.forEach((rs, gi) => (rs || []).forEach(x => {
                    const q = Number(x.q), o = vals[q] = vals[q] || { n: 0, c: {}, seen: {} };
                    if (!o.seen[gi]) { o.n += Number(x.n) || 0; o.seen[gi] = 1; }
                    const v = window.__ansRaw(x.v); o.c[v] = (o.c[v] || 0) + (Number(x.cnt) || 0);
                }));
            }
            sums[sec] = { sum, hidden, vals };
        }));
        all.forEach(w => { const s = sums[w.sec] || {}; w.dist = s.sum && s.sum[w.q]; w.vals = s.vals && s.vals[w.q]; w.hidden = s.hidden; });
        wrong.sort((a, b) => SEC_ORDER(a.sec) - SEC_ORDER(b.sec) || a.q - b.q);
        await loadImgs(wrong);
        return { st, exam, wrong, all, total, lost, answered, hasAns: Object.keys(mineBy).length > 0, distLabel: teacherForDist ? `${teacherForDist} 반` : '전체 응시자' };
    }

    const clean = (v) => String(v == null ? '' : v).replace(/^\d+\.?\s*/, '').trim();
    function areaText(w) {
        const r = w.info; if (!r) return { area: '', beh: '', diff: '' };
        const unit = clean(r.unit_name), sub = clean(r.sub_unit || r.subunit);
        const okSub = sub && sub !== '-' && sub !== 'null' && sub.replace(/\s/g, '') !== unit.replace(/\s/g, '');
        const beh = clean(r.behavior_domain || r.eval_name);
        return { area: [unit, okSub ? sub : ''].filter(Boolean).join(' · '), beh: beh && beh !== '-' ? beh : '', diff: clean(r.difficulty) };
    }
    function rateOf(w) {
        if (w.subj) { const o = w.vals; return o && o.n ? Math.round((o.c[w.k] || 0) / o.n * 1000) / 10 : null; }
        const a = w.dist; return a && a.n ? Math.round(a.c[Number(w.k) - 1] / a.n * 1000) / 10 : null;
    }
    const showAns = (w, v) => w.subj ? esc(v || '빈칸') : (MARK[Number(v)] || '빈칸');
    function card(w, mode) {
        const t = areaText(w), rate = rateOf(w);
        const tags = `${t.area ? `<span class="wn-tag">${esc(t.area)}</span>` : ''}${t.beh ? `<span class="wn-tag">${esc(t.beh)}</span>` : ''}`;
        const img = w.img ? `<img src="${esc(w.img)}" alt="${w.q}번 문항">` : `<div class="wn-noimg">문제 그림 없음 · 시험지 ${w.q}번을 보세요</div>`;
        if (mode === 'stu') return stuCard(w, t, tags, img, rate);
        // 상담용: 정답 · 배점 · 정답률 · 분포
        let dist = '';
        if (w.subj) {
            const o = w.vals, pc = c => Math.round(c / o.n * 1000) / 10;
            const wr = o && o.n ? Object.entries(o.c).filter(([v]) => v !== '' && v !== w.k).sort((a, b) => b[1] - a[1]).slice(0, 3) : [];
            dist = `<div>주관식${wr.length ? ` · 많이 쓴 오답 ${wr.map(([v, c]) => `<b style="color:${v === w.my ? '#d63a2b' : '#1b2430'}">${esc(v)}</b> ${pc(c)}%`).join(' · ')}` : ''}</div>`;
        } else if (w.dist && w.dist.n) {
            const a = w.dist, mx = Math.max(...a.c, 1), k = Number(w.k), my = Number(w.my);
            dist = `<div class="wn-hd">${a.c.map((v, i) => `<div class="${i + 1 === k ? 'k' : ''} ${i + 1 === my ? 'm' : ''}">${MARK[i + 1]} ${Math.round(v / a.n * 100)}%<i style="width:${Math.max(4, v / mx * 100)}%"></i></div>`).join('')}</div><div style="margin-top:3px">응시 ${a.n}명</div>`;
        } else dist = `<div>${w.hidden ? '응시 3명 미만이라 분포 숨김' : '분포 자료 없음'}</div>`;
        const info = `<div class="wn-info"><div class="row"><span>내 답 <b style="color:#d63a2b">${showAns(w, w.my)}</b></span><span>정답 <b style="color:#14965a">${showAns(w, w.k)}</b></span><span>배점 <b style="color:#1b2430">${w.pt || '-'}</b></span></div>
            <div>정답률 <b style="color:#1b2430">${rate == null ? '-' : rate + '%'}</b>${t.diff && t.diff !== '-' ? ` · 난이도 ${esc(t.diff)}` : ''}</div>${dist}</div>`;
        return `<div class="wn-q"><div class="wn-qt"><span class="no">${w.q}번</span>${w.pt ? `<span>${w.pt}점</span>` : ''}${tags}</div>
            <div class="wn-qb"><div>${img}</div>${info}</div></div>`;
    }
    const GRP = (sec) => SEC_ORDER(sec) <= 1 ? '국어' : SEC_ORDER(sec) <= 3 ? '수학' : SEC_ORDER(sec) === 4 ? '영어' : SEC_ORDER(sec) === 5 ? '한국사' : '탐구';
    // ── 학생용 과목별 양식 ──
    const FORM = (sec) => { const g = GRP(sec); return g === '국어' ? 'kor' : g === '영어' ? 'eng' : 'math'; };
    const WHY = {
        math: ['계산 실수', '조건 놓침', '개념 부족', '시간 부족'],
        kor: ['근거 안 찾음', '선지 잘못 읽음', '개념 부족', '시간 부족'],
        eng: ['어휘', '구문 해석', '연결어 놓침'],
    };
    const STAR = 70; // 정답률 이 % 이상인데 틀리면 ⭐ 꼭 맞힐 문항
    const isStar = (w) => !w.ok && rateOf(w) != null && rateOf(w) >= STAR;
    const ln = (label, cls) => `<div class="wn-ln ${cls || ''}">${label ? `<span>${label}</span>` : ''}</div>`;
    function stuCard(w, t, tags, img, rate) {
        const f = FORM(w.sec);
        const badge = w.ok ? '<span class="wn-conf">헷갈린 문제</span>' : isStar(w) ? `<span class="wn-star">⭐ 꼭 맞힐 문항 (정답률 ${rate}%)</span>` : rate != null && rate < 50 ? '<span class="wn-hot">많이 틀린 문제</span>' : '';
        const edit = `<button class="wn-edit wn-x" onclick="__wnToggle('${esc(w.key)}')" title="이 문항 빼기 (저장 안 됨)">빼기</button>`;
        // 틀린 이유 + 다시 풀기를 한 줄로
        const foot = `<div class="wn-f1"><span class="g"><b>${w.ok ? '헷갈린 이유' : '틀린 이유'}</b>${WHY[f].map(x => `☐ ${x}`).join(' ')}</span>
            <span class="g"><b>다시 풀기</b>${['①', '②', '③'].map(c => `${c} O·X <u>&nbsp;&nbsp;/&nbsp;&nbsp;</u>`).join(' ')}</span></div>`;
        // 오른쪽 칸 = 전부 풀이 자리. 짧은 기록은 문항 아래 한 줄(wn-f0)에 나란히
        const F0 = {
            math: ['처음 막힌 곳', '쓰인 개념 · 공식'],
            kor: ['정답 근거 (&nbsp;&nbsp;&nbsp;)문단 (&nbsp;&nbsp;&nbsp;)줄', '내 선지가 틀린 이유'],
            eng: ['모르는 단어 · 표현', '놓친 연결어 · 구문'],
        }[f];
        const SOLVE = { math: '풀이', kor: '선지 분석 · 메모', eng: '해석 · 메모' }[f];
        const right = `<div class="wn-rt"><div class="wn-solve" data-l="${SOLVE}"></div></div>`;
        const f0 = `<div class="wn-f0">${ln(F0[0])}${ln(F0[1])}</div>`;
        // 한 쪽에 1문제: 위 두 줄 대신 문제 바로 아래에 크게 (여러 줄)
        const big = `<div class="wn-big">
            ${f === 'kor' ? `<div class="wn-lab">정답 근거</div>${ln('(&nbsp;&nbsp;&nbsp;&nbsp;)문단 (&nbsp;&nbsp;&nbsp;&nbsp;)번째 줄')}<div class="wn-lab">${F0[1]}</div>${ln('')}${ln('')}${ln('')}`
                : `<div class="wn-lab">${F0[0]}</div>${ln('')}${ln('')}${ln('')}<div class="wn-lab">${F0[1]}</div>${ln('')}${ln('')}${ln('')}`}
            <div class="wn-lab">${w.ok ? '헷갈린 이유' : '틀린 이유'}</div><div class="ck">${WHY[f].map(x => `<span>☐ ${x}</span>`).join('')}<span>☐ 기타 ______</span></div>
            <div class="wn-lab">다시 풀기</div><div class="re">${['①', '②', '③'].map(c => `<span>${c} O · X <u>&nbsp;&nbsp;&nbsp;/&nbsp;&nbsp;&nbsp;</u></span>`).join('')}</div></div>`;
        const below = '';
        return `<div class="wn-q ${isStar(w) ? 'star' : ''}"><div class="wn-qt"><span class="no">${w.q}번</span>${w.pt ? `<span>${w.pt}점</span>` : ''}<span>내 답 <span class="my" style="${w.ok ? 'color:#1b2430' : ''}">${showAns(w, w.my)}</span></span>${tags}${badge}${edit}</div>
            <div class="wn-qb stu"><div class="wn-im">${img}${big}</div>${right}</div>${f0}${foot}</div>`;
    }
    // 담임이 화면에서 빼기 · 더하기 (저장 안 함, 이 화면을 닫기 전까지만)
    const editOf = (sid) => (W.edit[sid] = W.edit[sid] || { ex: new Set(), add: new Set() });
    function listOf(n) {
        const e = editOf(n.st.sid);
        return n.wrong.filter(w => !e.ex.has(w.key)).concat(n.all.filter(w => w.ok && e.add.has(w.key)));
    }
    window.__wnToggle = (key) => {
        const e = editOf(W.cur); if (!W.cur) return;
        if (e.add.has(key)) e.add.delete(key); else if (e.ex.has(key)) e.ex.delete(key); else e.ex.add(key);
        window.__wnRender();
    };
    window.__wnAdd = async () => {
        if (!W.cur) return;
        const n = await noteFor(W.cur), sec = $('wn-add-sec').value, q = parseInt($('wn-add-q').value, 10);
        const it = n.all.find(w => w.sec === sec && w.q === q);
        if (!it) { msg(`${SEC_NAME(sec)} ${q}번 자료가 없어요.`); return; }
        if (!it.ok) { editOf(W.cur).ex.delete(it.key); msg(`${q}번은 틀린 문항이라 원래 들어 있어요.`); window.__wnRender(); return; }
        editOf(W.cur).add.add(it.key);
        await loadImgs([it]);
        await window.__wnRender();
        msg(`${SEC_NAME(sec)} ${q}번을 '헷갈린 문제'로 더했어요 (저장 안 됨).`);
    };
    function sheet(n) {
        const mode = $('wn-mode').value, onlyImg = $('wn-noimg').checked, g = $('wn-subj').value;
        const st = n.st;
        const head = `<div class="wn-head"><div><h2>오답노트${mode === 'cns' ? ' <span style="font-size:14px;color:#7f8c8d">상담용</span>' : ''}</h2><div style="font-size:13px;margin-top:3px">${esc(n.exam)}</div></div>
              <div class="meta"><b style="font-size:17px;color:#1b2430">${esc(st.name)}</b> · ${esc(st.cls)}${st.seat ? ' · ' + esc(st.seat) : ''}<br>담임 ${esc(st.teacher || '-')}</div></div>`;
        if (!n.hasAns) return `<div class="wn-sheet">${head}<p style="padding:30px;text-align:center;color:#7f8c8d">${esc(n.exam)} 답안 자료가 없는 학생이에요.</p></div>`;
        const list = listOf(n).filter(w => (!onlyImg || w.img) && (!g || GRP(w.sec) === g));
        const bySec = {}; list.forEach(w => { (bySec[w.sec] = bySec[w.sec] || []).push(w); });
        const secs = Object.keys(bySec).sort((a, b) => SEC_ORDER(a) - SEC_ORDER(b));
        // 수학: ⭐ 먼저 / 국어 · 영어(지문 있는 과목): 지문 순서 → 그 지문 문항들 (⭐ 는 표시만, 같은 지문 문항이 흩어지지 않게)
        const gkey = (w) => w.pass ? w.pass.q_from : w.q;
        if (mode === 'stu') secs.forEach(sec => bySec[sec].sort((a, b) => FORM(sec) === 'math'
            ? (isStar(b) - isStar(a)) || a.ok - b.ok || a.q - b.q
            : (gkey(a) - gkey(b)) || a.q - b.q));
        const lost = list.filter(w => !w.ok).reduce((a, w) => a + w.pt, 0);
        const nStar = list.filter(isStar).length, nAdd = list.filter(w => w.ok).length;
        const e = editOf(st.sid);
        const exList = n.wrong.filter(w => e.ex.has(w.key));
        const allSecs = [...new Set(n.all.map(w => w.sec))].sort((a, b) => SEC_ORDER(a) - SEC_ORDER(b));
        const editBar = W.cur === st.sid ? `<div class="wn-edit wn-ebar"><b>담임 편집</b> <span style="color:#8a96a3">(저장 안 됨 · 이 화면에서만)</span><br>
            맞혔지만 헷갈린 문제 더하기 <select id="wn-add-sec">${allSecs.map(x => `<option value="${esc(x)}">${esc(SEC_NAME(x))}</option>`).join('')}</select>
            <input id="wn-add-q" type="number" min="1" max="60" placeholder="번호" style="width:70px"> <button class="wn-btn" onclick="__wnAdd()">더하기</button>
            ${exList.length ? `<br>뺀 문항: ${exList.map(w => `<button class="wn-btn" style="min-height:28px;padding:2px 8px" onclick="__wnToggle('${esc(w.key)}')">${esc(SEC_NAME(w.sec))} ${w.q}번 되돌리기</button>`).join(' ')}` : ''}</div>` : '';
        const line = `<div class="wn-line"><span>틀린 문항 <b class="bad">${list.length - nAdd}개</b></span>${nStar ? `<span>⭐ 꼭 맞힐 문항 <b>${nStar}개</b></span>` : ''}${nAdd ? `<span>헷갈린 문제 <b>${nAdd}개</b></span>` : ''}<span>놓친 배점 <b class="bad">−${lost}점</b></span>${secs.map(s => `<span>${esc(SEC_NAME(s))} <b>${bySec[s].length}</b></span>`).join('')}${mode === 'cns' ? `<span style="color:#8a96a3">분포 기준: ${esc(n.distLabel)}</span>` : ''}</div>`;
        let body = '';
        const shownPass = new Set();
        secs.forEach(sec => {
            const ws = bySec[sec];
            const wr = ws.filter(x => !x.ok);
            body += `<div class="wn-sec">${esc(SEC_NAME(sec))}<small>틀린 ${wr.length}문항 · −${wr.reduce((a, x) => a + x.pt, 0)}점${ws.length > wr.length ? ` · 헷갈린 ${ws.length - wr.length}` : ''}</small></div>`;
            ws.forEach(w => {
                if (w.pass && w.passImg && [].concat(w.passImg).length && !shownPass.has(w.pass.id)) { // 같은 지문은 한 번만
                    shownPass.add(w.pass.id);
                    const qs = ws.filter(x => x.pass && x.pass.id === w.pass.id).map(x => x.q + '번').join(' · ');
                    const pics = [].concat(w.passImg); // 길면 여러 장 → 장마다 따로 (쪽 나눔이 장 단위로)
                    pics.forEach((u, k) => { body += `<div class="wn-pass"><div class="t">지문 [${w.pass.q_from}~${w.pass.q_to}]${k ? ' <span style="font-weight:600">(이어서)</span>' : ''}<small>이 지문 문항: ${qs}</small></div><img src="${esc(u)}" alt="지문 ${w.pass.q_from}~${w.pass.q_to}"></div>`; });
                }
                body += mode === 'stu' ? card(w, mode) : card(w, mode).replace('<div class="wn-qt">', `<div class="wn-qt"><button class="wn-edit wn-x" onclick="__wnToggle('${esc(w.key)}')">빼기</button>`);
            });
        });
        const keys = mode === 'stu' && list.length ? `<div style="break-inside:avoid;page-break-inside:avoid;margin-top:16px;border-top:2px dashed #9fb0c6;padding-top:6px"><div style="font-size:11px;color:#8a96a3">✂ 여기를 잘라 정답표는 나중에 주세요</div><div class="wn-sec" style="margin-top:6px">정답표<small>${esc(st.name)} · ${esc(n.exam)}</small></div>
            ${secs.map(sec => `<div style="margin-top:8px;font-size:13px;font-weight:700">${esc(SEC_NAME(sec))}</div><div class="wn-keys">${bySec[sec].map(w => `<div><span>${w.q}번</span><b>${showAns(w, w.k)}</b><span style="color:#8a96a3">${w.pt ? w.pt + '점' : ''}</span></div>`).join('')}</div>`).join('')}</div>` : '';
        const done = mode === 'stu' && list.length ? `<div class="wn-done">다시 풀기 완료 ☐ <span>완료한 날 ______ / ______</span><span>담임 확인 ____________</span></div>` : '';
        return `<div class="wn-sheet">${editBar}${head}${line}${body || '<p style="padding:30px;text-align:center">틀린 문항이 없어요 👏</p>'}${done}${keys}
            <div class="wn-foot">학원 내부용 · 외부 공유 금지</div></div>`;
    }

    const distTeacher = (st) => $('wn-dist').value === 'mine' ? (st.teacher || null) : null;
    async function noteFor(sid) {
        const st = W.roster.find(r => r.sid === sid); if (!st) return null;
        const t = distTeacher(st), ck = sid + '|' + (t || '');
        if (!W.notes[ck]) W.notes[ck] = buildNote(W.exam, st, t).catch(e => { delete W.notes[ck]; throw e; });
        return W.notes[ck];
    }
    window.__wnRender = async function () {
        if (!W.cur) return;
        const my = ++W.seq;
        $('wn-view').innerHTML = '<div style="padding:60px;text-align:center;color:#7f8c8d">오답노트 만드는 중…</div>';
        try {
            const n = await noteFor(W.cur);
            if (my !== W.seq) return;
            $('wn-view').innerHTML = n ? sheet(n) : '';
            msg(n ? `${n.st.name}: 틀린 ${n.wrong.length}문항 · 그림 있는 문항 ${n.wrong.filter(w => w.img).length}개` : '');
        } catch (e) { if (my === W.seq) $('wn-view').innerHTML = `<div style="padding:40px;color:#e74c3c;text-align:center">만들지 못했어요: ${esc(e.message || e)}</div>`; }
    };

    // A4 한 쪽씩 직접 나누고, 쪽 아래 남는 자리는 그 쪽 마지막 문항의 풀이 칸으로 늘림
    function paginate() {
        const body = document.body;
        body.classList.add('wn-measure');
        $('wn-view').querySelectorAll('.wn-sheet').forEach(sh => sh.classList.toggle('wn-one', !!($('wn-one') && $('wn-one').checked)));
        try {
            const probe = document.createElement('div');
            probe.style.cssText = 'position:absolute;visibility:hidden;height:100mm;width:1px';
            body.appendChild(probe); const mm = probe.getBoundingClientRect().height / 100; probe.remove();
            const H = Math.floor((297 - 22 - 6) * mm); // 위아래 여백 11mm + 안전 6mm (화면·인쇄 글꼴 차이 대비)
            const outer = (el) => { const cs = getComputedStyle(el); if (cs.display === 'none') return 0; return el.getBoundingClientRect().height + parseFloat(cs.marginTop) + parseFloat(cs.marginBottom); };
            // 한 쪽에 1문제: 그림이 길어 한 쪽을 넘으면, 아래 기록 칸을 오른쪽 풀이 칸 아래로 옮김
            if ($('wn-one') && $('wn-one').checked) $('wn-view').querySelectorAll('.wn-q').forEach(q => {
                const big = q.querySelector('.wn-im .wn-big'), rt = q.querySelector('.wn-rt');
                if (big && rt && outer(q) > H) rt.appendChild(big);
            });
            $('wn-view').querySelectorAll('.wn-sheet').forEach(sh => {
                const kids = [...sh.children].filter(el => getComputedStyle(el).display !== 'none');
                const pages = []; let cur = [], used = 0;
                // 다음 문항이 안 들어가면, 같은 과목 안 뒤쪽 문항 중 들어가는 것을 먼저 채움 (빈 자리 줄이기)
                const isQ = (el) => el.classList.contains('wn-q');
                const one = $('wn-one') && $('wn-one').checked; // 한 쪽에 1문제
                const opens = (el) => isQ(el) || el.classList.contains('wn-sec') || el.classList.contains('wn-pass');
                const placed = new Set();
                const fit = (el) => { const h = outer(el); return used + h <= H; };
                for (let i = 0; i < kids.length; i++) {
                    const el = kids[i]; if (placed.has(el)) continue;
                    if (!one && cur.length && isQ(el) && !fit(el)) {
                        for (let j = i + 1; j < kids.length && isQ(kids[j]); j++) {
                            const c = kids[j]; if (placed.has(c)) continue;
                            if (fit(c)) { cur.push(c); used += outer(c); placed.add(c); }
                        }
                    }
                    placed.add(el);
                    place(el);
                }
                function place(el) {
                    let h = outer(el);
                    // 첫 쪽에 머리말만 남지 않게: 지문이 조금 넘치면 지문 그림을 남은 높이에 맞춰 살짝 줄임 (반 이상 줄이진 않음)
                    if (cur.length && used + h > H && el.classList.contains('wn-pass') && !cur.some(x => isQ(x) || x.classList.contains('wn-pass'))) {
                        const im = el.querySelector('img'), ih = im ? im.getBoundingClientRect().height : 0;
                        const avail = H - used - (h - ih) - 4;
                        if (im && avail >= ih * 0.6) { im.style.maxHeight = avail + 'px'; h = outer(el); }
                    }
                    // 한 쪽에 1문제: 지문만 있는 쪽 아래가 3분의 1 이상 남으면 그 지문의 첫 문항을 같은 쪽에
                    //   (안 들어가면 그 문항만 기록 칸을 기본 인쇄처럼 아래 두 줄로 줄여 봄, 그래도 안 되면 다음 쪽)
                    if (one && isQ(el) && cur.length && used + h > H && H - used >= H / 3
                        && cur.some(x => x.classList.contains('wn-pass')) && !cur.some(isQ)) {
                        el.classList.add('wn-lite'); h = outer(el);
                        if (used + h > H) { el.classList.remove('wn-lite'); h = outer(el); }
                    }
                    if (cur.length && (used + h > H || (one && opens(el) && cur.some(isQ)))) {
                        const carry = [];
                        while (cur.length > 1 && cur[cur.length - 1].classList.contains('wn-sec')) carry.unshift(cur.pop()); // 제목만 혼자 남지 않게
                        pages.push(cur); cur = carry; used = carry.reduce((a, x) => a + outer(x), 0);
                    }
                    cur.push(el); used += h;
                }
                if (cur.length) pages.push(cur);
                const hidden = [...sh.children].filter(el => !kids.includes(el));
                sh.innerHTML = ''; hidden.forEach(el => sh.appendChild(el));
                pages.forEach(list => { const pg = document.createElement('div'); pg.className = 'wn-page'; list.forEach(el => pg.appendChild(el)); sh.appendChild(pg); });
                sh.classList.add('wn-pgd');
                sh.querySelectorAll('.wn-page').forEach(pg => {
                    if (pg.firstElementChild) pg.firstElementChild.style.marginTop = '0';
                    const qs = pg.querySelectorAll('.wn-q .wn-rt'); if (!qs.length) return;
                    const last = pg.lastElementChild;
                    const extra = H - (last.getBoundingClientRect().bottom + parseFloat(getComputedStyle(last).marginBottom) - pg.getBoundingClientRect().top);
                    if (extra > 30) { const rt = qs[qs.length - 1]; rt.style.minHeight = (rt.getBoundingClientRect().height + extra) + 'px'; }
                });
            });
        } finally { body.classList.remove('wn-measure'); }
    }
    window.__wnPrint = async function (many) {
        const ids = many ? [...document.querySelectorAll('.wn-chk:checked')].map(c => c.value) : (W.cur ? [W.cur] : []);
        if (!ids.length) { msg(many ? '인쇄할 학생을 체크해 주세요.' : '먼저 학생을 골라 주세요.'); return; }
        const my = ++W.seq;
        const parts = [];
        for (let i = 0; i < ids.length; i++) {
            msg(`인쇄 준비 중… ${i + 1}/${ids.length}`);
            try { const n = await noteFor(ids[i]); if (n) parts.push(sheet(n)); } catch (e) { console.warn('오답노트 실패', ids[i], e); }
            if (my !== W.seq) return;
        }
        $('wn-view').innerHTML = parts.join('');
        await Promise.all([...$('wn-view').querySelectorAll('img')].map(im => im.complete ? null : new Promise(r => { im.onload = im.onerror = r; })));
        try { paginate(); } catch (e) { console.warn('쪽 나누기 실패 (기본 인쇄로 진행)', e); }
        msg(`${parts.length}명 준비 완료`);
        document.body.classList.add('wn-printing');
        setTimeout(() => { try { window.print(); } finally { setTimeout(() => document.body.classList.remove('wn-printing'), 500); } }, 100);
    };

    // 자르기에서 저장 · 지우기를 하면 새로고침 없이 바로 반영: 그 시험의 문항 · 지문 목록을 다시 받고, 열린 정오표 🖼 와 오답노트를 다시 그림
    async function refreshExam(exam) {
        if (!exam) return;
        delete cropCache[exam]; delete passCache[exam];
        errShown.filter(x => x.exam === exam && x.container.isConnected).forEach(({ container }) => {
            container.querySelectorAll('.wn-pic').forEach(b => { b.parentElement.textContent = b.textContent.replace(/🖼/g, '').trim(); });
            markPics(container, exam).catch(e => console.warn('문항 그림 다시 표시 실패(무시):', e));
        });
        if (W.exam === exam) { W.notes = {}; if (W.cur && $('wn-modal') && $('wn-modal').classList.contains('on')) window.__wnRender(); }
    }
    window.__wnRefreshExam = refreshExam;
    function hookCrop() {
        const orig = window.__qcSave;
        if (typeof orig !== 'function' || orig.__wn) return;
        const wrapped = async function () {
            const exam = (document.getElementById('qc-exam') || {}).value;
            try { return await orig.apply(this, arguments); }
            finally { refreshExam(String(exam || '').trim()); }
        };
        wrapped.__wn = true;
        window.__qcSave = wrapped;
    }
    const start = () => { mount(); hookErrata(); hookCrop(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
