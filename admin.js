const SB_URL = "https://kqxhxrbpxwdmuvcyhcua.supabase.co";
const SB_KEY = "sb_publishable_T9CnSuoTX52psrp5vZbYuA_6ZTCTlZM";
const _supabase = supabase.createClient(SB_URL, SB_KEY);

let loggedInManager = localStorage.getItem('managerName');
let loggedInRole = localStorage.getItem('managerRole');
let loggedInId = localStorage.getItem('managerId');

// 💡 글로벌 상태 변수
window.__currentSortMode = 'name'; // 기본값: 이름순
window.__radarCurrentType = 'unit'; // 레이더 차트 (단원별/행동영역별)
window.__radarCurrentSubj = null;   // 레이더 차트 (선택된 과목)
window.__examTypeToggles = {
    '더프': false,
    '오메가': false,
    '전대실모': false,
    '평가원': false,
    '기타': false // 💡 더프 · 오메가 · 전대실모 · 평가원 밖의 시험
};

// 💡 [여기에 추가!] 30% 컷 및 과목 토글 글로벌 상태 명시적 선언
window.__toggles = { topTotal: false, topChoice: false, topClass: false, topHS: false, topGreen: false, topBlue: false, topMed: false, topSKY: false };
window.__subjectToggles = { kor: true, math: true, tam1: true, tam2: true, eng: true };

// 💡 [안전] 화면에 글자를 넣기 전에 특수문자를 바꿔 줌 (이상한 글자가 들어와도 화면이 깨지지 않게)
window.__esc = function(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};

// 💡 [보안 2026-11-29] 학생이 직접 쓰는 글이 들어오는 표(태블릿 '기타' 사유 · 설문 사유 등)는
//    받자마자 특수문자를 바꿔 둠 → 화면 어디에 넣어도 코드로 실행되지 않음.
//    (& < > " ' 가 없는 보통 글자는 그대로라서 '화장실/정수기' 같은 비교는 그대로 동작)
window.__TEXT_TABLES = new Set(['move_log', 'survey_log', 'edu_score_log', 'sleep_log']);
window.__cleanRows = function(table, rows) {
    if (!window.__TEXT_TABLES.has(table) || !Array.isArray(rows)) return rows;
    const bad = /[&<>"']/;
    rows.forEach(r => {
        if (!r || typeof r !== 'object') return;
        for (const k in r) { const v = r[k]; if (typeof v === 'string' && bad.test(v)) r[k] = window.__esc(v); }
    });
    return rows;
};

// 💡 [과목 이름 정리] 같은 과목이 여러 이름으로 들어와도 하나로 (등수 · 30% 선 · 정오표 · 비교에 모두 사용)
//    예: '생명과학1' · '생명1' · '생명과학I' → '생명과학1', '언매' · '언어와 매체' · '국어-언매' → '언어와매체'
window.__subjKey = function(name) {
    let s = String(name == null ? '' : name).trim().replace(/\s+/g, '').replace(/·/g, '');
    if (!s || s === '-') return '';
    s = s.replace(/II/g, '2').replace(/I/g, '1').replace(/Ⅱ/g, '2').replace(/Ⅰ/g, '1');
    // 오타 · 줄임 (2026-11-28 실제 자료 확인: '세계'는 더프에서 세계사, '동아'는 동아시아사)
    if (s === '세계' || s === '세게사') return '세계사';
    if (s === '동아') return '동아시아사';
    if (s === '사화문화') return '사회문화';
    const short = s.match(/^(물|화|생|지)([12])$/); // '물1' · '화2' · '생1' · '지1' 같은 줄임
    if (short) return ({ '물': '물리학', '화': '화학', '생': '생명과학', '지': '지구과학' })[short[1]] + short[2];
    if (s.includes('화법') || s.includes('화작')) return '화법과작문';
    if (s.includes('언어') || s.includes('언매')) return '언어와매체';
    if (s.includes('미적')) return '미적분';
    if (s.includes('확률') || s.includes('확통')) return '확률과통계';
    if (s.includes('기하')) return '기하';
    if ((s.includes('생활') && s.includes('윤리')) || s.includes('생윤')) return '생활과윤리'; // 💡 '성공적인직업생활'이 섞이지 않게
    if ((s.includes('윤리') && s.includes('사상')) || s.includes('윤사')) return '윤리와사상';
    if (s.includes('한국지리') || s.includes('한지')) return '한국지리';
    if (s.includes('세계지리') || s.includes('세지')) return '세계지리';
    if (s.includes('동아시아') || s.includes('동사')) return '동아시아사';
    if (s.includes('세계사')) return '세계사';
    if (s.includes('정치') || s.includes('정법')) return '정치와법';
    if (s.includes('상업')) return '상업경제'; // 💡 [버그 수정] 예전엔 '경제'로 묶였음
    if (s.includes('경제')) return '경제';
    if ((s.includes('사회') && s.includes('문화')) || s.includes('사문')) return '사회문화';
    if (s.includes('물리') && s.includes('1')) return '물리학1';
    if (s.includes('화학') && s.includes('1')) return '화학1';
    if ((s.includes('생명') || s.includes('생물')) && s.includes('1')) return '생명과학1';
    if ((s.includes('지구') || s.includes('지학')) && s.includes('1')) return '지구과학1';
    if (s.includes('물리') && s.includes('2')) return '물리학2';
    if (s.includes('화학') && s.includes('2')) return '화학2';
    if ((s.includes('생명') || s.includes('생물')) && s.includes('2')) return '생명과학2';
    if ((s.includes('지구') || s.includes('지학')) && s.includes('2')) return '지구과학2';
    if (s === '수학1' || s === '수1') return '수학1';
    if (s === '수학2' || s === '수2') return '수학2';
    if (s.includes('영어')) return '영어';
    if (s.includes('국어')) return '국어';
    if (s.includes('수학')) return '수학';
    return s;
};
window.__sameSubj = (a, b) => { const ka = window.__subjKey(a); return !!ka && ka === window.__subjKey(b); };

// 💡 [반 묶기] 성적 자료의 반 이름 정리: 'HS', 'HS-1반', 'HS-2반' → 'HS' 하나로
window.__normGroup = function(g) {
    const s = String(g == null ? '' : g).trim();
    if (!s || s === '미배정' || s === '-') return '';
    if (/^HS/i.test(s)) return 'HS';
    return s;
};
// 💡 [외부생] 기본은 빼고 계산, [외부생 포함] 버튼으로 넣기
window.__includeExternal = false;
window.__isExternal = (s) => window.__normGroup(s.class_group) === '외부생';
window.__examPool = function(examLabel) {
    return (window.__allMockScores || []).filter(s => s.exam_label === examLabel && (window.__includeExternal || !window.__isExternal(s)));
};
window.__toggleExternal = function() {
    window.__includeExternal = !window.__includeExternal;
    window.__renderGradeTrendUI();
};

// 💡 [시험 순서] 올린 순서가 아니라 시험 순서로: 라벨의 'N월' → 없으면(오메가 등) 처음 올린 달, 같은 달이면 회차 순
window.__sortExamsInOrder = function(rows, allRows) {
    const firstUpload = {};
    (allRows || rows).forEach(r => {
        const t = r.created_at ? new Date(r.created_at).getTime() : NaN;
        if (!isNaN(t) && (firstUpload[r.exam_label] === undefined || t < firstUpload[r.exam_label])) firstUpload[r.exam_label] = t;
    });
    const key = (label) => {
        const L = String(label || '');
        const m = L.match(/(\d{1,2})\s*월/);
        let month = m ? Number(m[1]) : (L.includes('수능') ? 11.5 : NaN);
        if (isNaN(month) && firstUpload[label] !== undefined) month = new Date(firstUpload[label]).getMonth() + 1;
        if (isNaN(month)) month = 99;
        const r = L.match(/(\d+)\s*회/);
        return [month, r ? Number(r[1]) : 0, firstUpload[label] || 0];
    };
    return rows.slice().sort((a, b) => {
        const ka = key(a.exam_label), kb = key(b.exam_label);
        for (let i = 0; i < 3; i++) if (ka[i] !== kb[i]) return ka[i] - kb[i];
        return 0;
    });
};

// 시험 라벨에서 종류를 추출하는 도우미 함수
const getExamType = (label) => {
    if (label.includes('더프')) return '더프';
    if (label.includes('오메가')) return '오메가';
    if (label.includes('전대실모')) return '전대실모';
    if (label.includes('평가원') || label.includes('6월') || label.includes('9월') || label.includes('수능')) return '평가원'; // 👈 추가
    return '기타';
};

// 💡 글로벌 상태 변수 (기존 변수들 아래에 추가)
window.__cutoffPercent = 30; // 기본값 30%

window.__changeCutoffPercent = function(val) {
    let p = parseInt(val, 10);
    if (isNaN(p) || p < 1) p = 1; // 최소 1%
    if (p > 100) p = 100;         // 최대 100%
    window.__cutoffPercent = p;
    window.__renderGradeTrendUI(); // 화면(그래프) 즉시 새로고침
};

// =========================================================
// 💡 [신규 기능] 타임머신(과거/미래 현황판 조회) 상태 변수
// =========================================================
window.__viewDate = null;   // 사용자가 선택한 날짜 (없으면 실제 오늘)
window.__viewPeriod = null; // 사용자가 선택한 교시 (없으면 실제 현재 교시)

window.__changeViewDate = function(dateStr) {
    window.__viewDate = dateStr;
    init(); // 🌟 날짜 변경 시 바둑판 즉시 새로고침
};

window.__changeViewPeriod = function(period) {
    window.__viewPeriod = period;
    init(); // 🌟 교시 변경 시 바둑판 즉시 새로고침
};

window.__resetViewDate = function() {
    window.__viewDate = null;
    window.__viewPeriod = null;
    init(); // 🌟 현재 시간으로 초기화 후 새로고침
};

// =========================================================
// 💡 [신규 기능] 전체(누적) 보기 토글 함수
// =========================================================
window.__isCumulativeRadar = false; // 기본값은 '해당 시험만 보기'

window.__toggleCumulativeRadar = function() {
    window.__isCumulativeRadar = !window.__isCumulativeRadar;
    // 토글 후 현재 보고 있는 시험 기준으로 다시 데이터 로드 (내부적으로 누적 합산)
    window.__loadGradeErrata(window.__currentSummaryExam);
};

// 💡 숫자 추출 도구 및 강제 순서표
const getSafeNum = (val) => {
    if (typeof val === 'number') return val;
    const match = String(val || "").match(/\d+/);
    return match ? parseInt(match[0], 10) : 9999;
};

const KOR_UNIT_ORDER = {
    '인문': 1, '사회': 2, '과학': 3, '기술': 4, '예술': 5, '독서이론': 6, '융합': 7,
    '현대시': 8, '현대소설': 9, '고전시가': 10, '고전소설': 11, '수필': 12, '극': 13, '갈래복합': 14,
    '화법': 15, '작문': 16, '언어': 15, '매체': 16
};

const EDU_SCORE_MAP = {
    "전자기기 부정사용": 10, "핸드폰 무단사용": 7, "핸드폰 미제출": 7, "무단결석": 7, "무단이탈": 7,
    "타층/타관 무단출입": 5, "원내대화": 5, "무단지각": 5, "모의고사 무단 1회 미응시": 5,
    "취침강제하원(7회)": 3, "음식물섭취": 3, "입/퇴실 미준수": 3,
    "지각": 1, "자습 중 이동 태블릿 미입력": 1, "취침": 1
};

// =========================================================
// 💡 [신규 기능] 스마트 알림판 숨김(✅) 처리 및 복구(✕), 상세 보기(🔗)
// =========================================================
window.__ackAlert = function(studentId, category, currentValue) {
    const el = document.getElementById(`alert-badge-${studentId}-${category}`);
    if (el) {
        // 부드럽게 사라지는 애니메이션
        el.style.transition = 'all 0.3s ease';
        el.style.opacity = '0';
        el.style.transform = 'scale(0.8)';
    }
    // 애니메이션 후 로컬스토리지에 저장하고 화면 새로고침(보관함으로 이동)
    setTimeout(() => {
        let ackData = JSON.parse(localStorage.getItem('smartAlertAck') || '{}');
        ackData[`${studentId}_${category}`] = { timestamp: Date.now(), valueAtAck: currentValue };
        localStorage.setItem('smartAlertAck', JSON.stringify(ackData));
        init();
    }, 300);
};

window.__undoAlert = function(studentId, category) {
    // 숨김 기록에서 삭제하고 즉시 원상복구
    let ackData = JSON.parse(localStorage.getItem('smartAlertAck') || '{}');
    delete ackData[`${studentId}_${category}`];
    localStorage.setItem('smartAlertAck', JSON.stringify(ackData));
    init();
};

window.__openDetailFromAlert = function(studentId) {
    // 💡 원클릭 연동: 알림판에서 이름 클릭 시 딜레이 없이 바로 상세 페이지 오픈!
    if (!window.__allStudentsData) return;
    const s = window.__allStudentsData.find(x => x.student_id === studentId);
    if (s) {
        const studentObj = { seat: s.seat_no, studentId: s.student_id, name: s.name, teacher: s.teacher_name, className: s.class_name };
        window.__loadStudentDetail(studentObj);
    }
};

// =========================================================
// 💡 [신규 기능] 담임별 보기 시 특정 반 접기/펴기 함수
// =========================================================
window.__toggleTeacherGroup = function(groupId) {
    const cards = document.querySelectorAll('.' + groupId);
    const icon = document.getElementById('icon-' + groupId);
    if (cards.length === 0) return;

    // 첫 번째 카드의 상태를 보고 현재 접혀있는지 펴져있는지 판단
    const isCurrentlyHidden = cards[0].style.display === 'none';

    cards.forEach(card => {
        if (isCurrentlyHidden) {
            // 펴기: display를 먼저 살리고, 찰나의 지연 후 투명도/크기 복구 (부드러운 애니메이션)
            card.style.display = '';
            setTimeout(() => {
                card.style.opacity = '1';
                card.style.transform = 'scale(1)';
            }, 10);
        } else {
            // 접기: 투명도/크기를 먼저 줄이고, 애니메이션이 끝나면 display: none 처리
            card.style.opacity = '0';
            card.style.transform = 'scale(0.95)';
            setTimeout(() => {
                card.style.display = 'none';
            }, 200);
        }
    });

    // 헤더의 화살표 아이콘(▼/◀) 회전 애니메이션
    if (icon) {
        icon.style.transform = isCurrentlyHidden ? 'rotate(0deg)' : 'rotate(-90deg)';
    }
};

// =========================================================
// 1. 공통 유틸리티 (로그인, 로그아웃, 시간) - 🌟 완벽 디버깅 버전 🌟
// =========================================================
async function handleLogin() {
    const id = document.getElementById('admin-id').value.trim();
    const pw = document.getElementById('admin-pw').value; // 💡 비밀번호는 공백도 그대로 (앞뒤 공백을 지우면 맞는 비밀번호도 틀릴 수 있음)
    const loginMsg = document.getElementById('login-msg');

    if (!id || !pw) { loginMsg.innerText = "아이디와 비밀번호를 모두 입력해주세요."; return; }

    loginMsg.innerText = "보안 로그인 처리 중입니다..."; // 진행 상태 표시

    try {
        // 1. Auth 로그인 (아이디만 입력해도 알아서 이메일로 변환)
        const loginEmail = id.includes('@') ? id : `${id}@megastudy.net`;

        const { data: authData, error: authError } = await _supabase.auth.signInWithPassword({
            email: loginEmail,
            password: pw
        });

        if (authError) throw authError;

        // 2. managers 테이블에서 내 권한 정보 가져오기
        const searchId = id.includes('@') ? id.split('@')[0] : id;

        // 💡 대소문자 무시(.ilike)하고 검색, maybeSingle 대신 배열로 받아 정확히 확인
        const { data: managerData, error: managerError } = await _supabase
            .from('managers')
            .select('*')
            .ilike('manager_id', searchId);

        // 만약 RLS나 DB 자체에서 에러가 났다면 화면에 에러 이유를 출력
        if (managerError) {
            try { await _supabase.auth.signOut({ scope: 'local' }); } catch (e) {} // 💡 확인 실패 시 로그인도 풀기
            loginMsg.innerHTML = `<span style="color:#e74c3c;">관리자 정보를 확인하지 못했습니다: ${window.__esc(managerError.message)}</span>`;
            return;
        }

        // 성공적으로 매니저 정보를 찾았다면
        if (managerData && managerData.length > 0) {
            const mgr = managerData[0];
            localStorage.setItem('managerName', mgr.manager_name);
            localStorage.setItem('managerRole', mgr.role);
            localStorage.setItem('managerId', mgr.manager_id);
            localStorage.setItem('loginTimestamp', Date.now());
            location.reload();
        } else {
            // DB에 데이터가 없거나 못 가져왔을 때, 어떤 아이디로 찾았는지 정확히 표시
            try { await _supabase.auth.signOut({ scope: 'local' }); } catch (e) {} // 💡 관리자 명단에 없으면 로그인도 풀기
            loginMsg.innerHTML = `<span style="color:#e74c3c;">DB에 <b>[${window.__esc(searchId)}]</b> 관리자 정보가 없습니다.</span><br><span style="font-size:12px; color:#7f8c8d;">(managers 테이블에 아이디가 있는지, RLS 정책이 맞는지 확인해주세요)</span>`;
        }
    } catch (err) {
        loginMsg.innerText = "로그인 실패: 아이디나 비밀번호를 확인해주세요.";
        console.error("로그인 에러:", err);
    }
}

async function handleLogout() {
    // 💡 [보안] 서버 쪽 로그인 세션도 끊고 나서 브라우저 저장소 정리
    try { await _supabase.auth.signOut({ scope: 'local' }); } catch (e) { console.warn('로그아웃 처리 중 오류(무시):', e); }
    // 💡 [2026-12-05] 알림판 숨김 기록(smartAlertAck)은 로그인 정보가 아니라서 남겨 둠
    const keepAck = localStorage.getItem('smartAlertAck');
    localStorage.clear();
    if (keepAck) localStorage.setItem('smartAlertAck', keepAck);
    location.reload();
}

// =========================================================
// 💡 [추가 기능] 출결 데이터 1000개 제한 해제 헬퍼 함수
// =========================================================
window.__fetchAllAttendance = async function(studentId) {
    let allData = [];
    let fetchMore = true;
    let startIdx = 0;

    while (fetchMore) {
        const { data, error } = await _supabase
            .from('attendance')
            .select('*')
            .eq('student_id', studentId)
            .order('attendance_date', { ascending: false })
            .order('period', { ascending: true }) // 💡 [버그 수정] 같은 날짜 안에서도 순서 고정 → 나눠 받을 때 중복/누락 방지
            .range(startIdx, startIdx + 999);

        if (error) throw error;

        if (data && data.length > 0) {
            allData = allData.concat(data);
            startIdx += 1000;
            // 1000개 미만으로 가져왔다면 마지막 페이지이므로 루프 종료
            if (data.length < 1000) fetchMore = false;
        } else {
            fetchMore = false;
        }
    }
    // Promise.all 형식에 맞추기 위해 객체 형태로 반환
    return { data: allData };
};

// =========================================================
// 💡 [업그레이드] 최근 N일치 데이터 1000개 무제한 가져오기 (스마트 알림판용)
// =========================================================
// =========================================================
// 💡 [속도 개선] 1000건 제한을 넘는 데이터를 "병렬"로 나눠 받는 공통 함수
// - 첫 페이지에서 전체 건수를 확인한 뒤, 나머지 페이지를 최대 6개씩 동시에 요청
// - makeQuery(): 매번 새 쿼리를 만들어 돌려주는 함수 (정렬이 고정돼 있어야 누락/중복이 없음)
// =========================================================
window.__fetchAllPages = async function(makeQuery, label) {
    const PAGE = 1000, PARALLEL = 6;
    const first = await makeQuery({ count: 'exact' }).range(0, PAGE - 1);
    if (first.error) { console.error(`${label} 로드 에러:`, first.error); return { data: [], error: first.error }; }
    const done = (d, error) => (error ? { data: window.__cleanRows(label, d), error } : { data: window.__cleanRows(label, d) });

    let allData = first.data || [];
    const total = (typeof first.count === 'number') ? first.count : allData.length;
    if (allData.length < PAGE || total <= PAGE) return done(allData);

    const starts = [];
    for (let s = PAGE; s < total; s += PAGE) starts.push(s);

    for (let i = 0; i < starts.length; i += PARALLEL) {
        const batch = starts.slice(i, i + PARALLEL);
        const results = await Promise.all(batch.map(s => makeQuery().range(s, s + PAGE - 1)));
        for (const r of results) {
            if (r.error) { console.error(`${label} 로드 에러:`, r.error); return done(allData, r.error); }
            allData = allData.concat(r.data || []);
        }
    }
    return done(allData);
};

// 💡 [버그 예방] 학생 한 명의 기록 전체 (1,000건이 넘어도 빠짐없이, 순서 고정)
const STUDENT_ROW_ORDER = {
    move_log:      [['move_date', false], ['move_time', false], ['id', true]],
    edu_score_log: [['score_date', false], ['score_time', false], ['id', true]],
    sleep_log:     [['sleep_date', false], ['period', true]],
    survey_log:    [['survey_date', false], ['survey_time', false], ['id', true]]
};
window.__fetchStudentRows = function(tableName, studentId) {
    return window.__fetchAllPages((opts) => {
        let q = _supabase.from(tableName).select('*', opts).eq('student_id', studentId);
        (STUDENT_ROW_ORDER[tableName] || []).forEach(([col, asc]) => { q = q.order(col, { ascending: asc }); });
        return q;
    }, tableName);
};

// 최근 N일치 데이터 가져오기 (스마트 알림판/현황판용)
// endDate: 이 날짜까지만 (없으면 끝 제한 없음), columns: 필요한 칸만 (없으면 전체)
window.__fetchRecentData = async function(tableName, dateCol, startDate, endDate, columns) {
    return window.__fetchAllPages((opts) => {
        let query = _supabase.from(tableName).select(columns || '*', opts).gte(dateCol, startDate);
        if (endDate) query = query.lte(dateCol, endDate);
        // 출결 데이터는 꼬이지 않게 학생/교시/날짜 순으로 고정 정렬(누락 방지)
        if (tableName === 'attendance') {
            query = query.order('student_id', { ascending: true }).order('period', { ascending: true }).order('attendance_date', { ascending: false });
        } else if (tableName === 'sleep_log') {
            // 💡 [버그 수정] 1,000건이 넘을 때 중복/누락이 없도록 순서 고정
            query = query.order('sleep_date', { ascending: false }).order('student_id', { ascending: true }).order('period', { ascending: true });
        } else if (tableName === 'move_log' || tableName === 'survey_log') {
            query = query.order('id', { ascending: true });
        }
        return query;
    }, tableName);
};

window.__fetchAllEduScores = async function() {
    let allData = [];
    let fetchMore = true;
    let startIdx = 0;
    while (fetchMore) {
        const { data, error } = await _supabase
            .from('edu_score_log')
            .select('*')
            // 🚨 [필수 추가] 누락 방지용 정렬 기준
            .order('score_date', { ascending: false })
            .order('score_time', { ascending: false })
            .order('id', { ascending: true }) // 💡 [버그 수정] 같은 날짜·시간끼리도 순서 고정
            .range(startIdx, startIdx + 999);
        if (error) break;
        if (data && data.length > 0) {
            allData = allData.concat(data);
            startIdx += 1000;
            if (data.length < 1000) fetchMore = false;
        } else {
            fetchMore = false;
        }
    }
    return { data: window.__cleanRows('edu_score_log', allData) };
};

// =========================================================
// 💡 [추가 기능] 엔터키 로그인 지원
// =========================================================
document.addEventListener('keydown', function(e) {
    if (e.key === 'Enter') {
        // 로그인 섹션이 현재 화면에 보이고 있는 상태인지 확인
        const loginSection = document.getElementById('login-section');
        if (loginSection && loginSection.style.display !== 'none') {
            handleLogin();
        }
    }
});

// 💡 교시 시간표 (현재 교시 계산 + 자동 새로고침에서 함께 사용)
const PERIOD_SCHEDULE = [
    { p: "1", start: "08:00", end: "08:30" }, { p: "2", start: "08:50", end: "10:10" },
    { p: "3", start: "10:30", end: "12:10" }, { p: "4", start: "13:20", end: "14:30" },
    { p: "5", start: "14:50", end: "15:50" }, { p: "6", start: "16:10", end: "17:30" },
    { p: "7", start: "18:40", end: "20:10" }, { p: "8", start: "20:30", end: "22:00" }
];

function getCurrentPeriod() {
    const SCHEDULE = PERIOD_SCHEDULE;
    const now = new Date();
    const currentTime = now.getHours().toString().padStart(2, '0') + ":" + now.getMinutes().toString().padStart(2, '0');

    for (let i = 0; i < SCHEDULE.length; i++) {
        if (currentTime < SCHEDULE[i].end) return SCHEDULE[i].p;
    }
    return "8";
}

// =========================================================
// 💡 [추가 기능] 시간 -> 교시 변환 헬퍼 함수 (지각 계산용)
// =========================================================
window.__getPeriodFromTime = function(timeStr) {
    if (!timeStr) return 1;
    const [h, m] = timeStr.split(':').map(Number); const t = h * 60 + m;
    if (t < 8*60+30) return 1; if (t < 10*60+10) return 2; if (t < 12*60+10) return 3;
    if (t < 14*60+30) return 4; if (t < 15*60+50) return 5; if (t < 17*60+30) return 6;
    if (t < 20*60+10) return 7; return 8;
};

// =========================================================
// 💡 [신규 기능] 교육점수(벌점) 데이터 전처리 헬퍼
// 휴먼 에러 중복 방지(Set) 및 '취침' 당일 합산 특수 처리
// =========================================================
window.__processEduScores = function(rawEduData) {
    if (!rawEduData || !Array.isArray(rawEduData)) return [];

    const seen = new Set();
    const sleepAgg = {};
    const processed = [];

    rawEduData.forEach(el => {
        const score = EDU_SCORE_MAP[el.reason] || 0;
        // DB 스크린샷 기준 return_period에 교시가 들어갈 수도 있으므로 호환성 추가
        const period = el.period || el.return_period || window.__getPeriodFromTime(el.score_time) || "1";

        if (el.reason === '취침') {
            // 💡 [해결 포인트] 취침은 교시/시간 입력 없이 횟수로 연타하는 경우가 많음.
            // 따라서 까다로운 중복 검사(seen)를 패스하고, 무조건 날짜 기준으로 합산(Agg)시킵니다!
            const aggKey = `${el.student_id}_${el.score_date}`;
            if (!sleepAgg[aggKey]) {
                sleepAgg[aggKey] = { ...el, sleepCount: 1, calculated_score: score };
            } else {
                sleepAgg[aggKey].sleepCount += 1;
                sleepAgg[aggKey].calculated_score += score;
            }
        } else {
            // 💡 다른 일반 벌점(지각 등)은 날짜+시간+사유+점수+교시가 완전 동일하면 휴먼 에러로 간주해 차단
            const dedupKey = `${el.student_id}_${el.score_date}_${el.score_time}_${el.reason}_${score}_${period}`;

            if (seen.has(dedupKey)) return; // 이미 본 데이터면 무시!
            seen.add(dedupKey);

            // 통과한 벌점만 추가
            processed.push({ ...el, calculated_score: score, display_reason: el.reason });
        }
    });

    // 병합된 취침 데이터를 배열에 다시 삽입
    Object.values(sleepAgg).forEach(sleepObj => {
        sleepObj.display_reason = sleepObj.sleepCount > 1 ? `취침 (${sleepObj.calculated_score}점)` : `취침`;
        processed.push(sleepObj);
    });

    // 최신순으로 정렬 (날짜 내림차순 -> 시간 내림차순)
    processed.sort((a, b) => {
        if (a.score_date !== b.score_date) return a.score_date > b.score_date ? -1 : 1;
        const tA = a.score_time || "00:00";
        const tB = b.score_time || "00:00";
        return tA > tB ? -1 : 1;
    });

    return processed;
};

// =========================================================
// 💡 [신규 기능] 이동/상담 로그 전처리 헬퍼 (스케줄 달력용)
// 취소된 상담 제외 & 상담의 실제 날짜와 시간(return_period) 추출
// =========================================================
window.__processMoveLogs = function(rawMoveData) {
    if (!rawMoveData || !Array.isArray(rawMoveData)) return [];

    // 1. '상담 취소'된 시간(return_period) 수집
    const canceledPeriods = new Set();
    rawMoveData.forEach(log => {
        if (log.reason.includes('취소') && log.return_period) {
            canceledPeriods.add(log.return_period);
        }
    });

    const processed = [];
    rawMoveData.forEach(log => {
        // 2. 취소된 기록이거나 취소 원본 기록이면 달력(스케줄)에서 제외
        if (log.reason.includes('취소')) return;
        if (log.reason.includes('상담') && canceledPeriods.has(log.return_period)) return;

        // 3. 💡 [핵심 수정] 스케줄 매핑용 기준 날짜 및 시간 동시 추출
        let targetDate = log.move_date;
        let targetTime = log.move_time; // 기본값은 원본 신청 시간

        if (log.reason.includes('상담') && log.return_period && log.return_period.includes('-')) {
            // "2026-04-21 13:20" 형태를 쪼개서 날짜와 시간 각각 담기
            const parts = log.return_period.split(' ');
            targetDate = parts[0]; // "2026-04-21"
            if (parts.length > 1) {
                targetTime = parts[1]; // "13:20"
            }
        }

        // target_time 속성 추가
        processed.push({ ...log, target_date: targetDate, target_time: targetTime });
    });

    return processed;
};

// =========================================================
// 2. 메인 화면 초기화 (바둑판 카드)
// =========================================================
async function init() {
    // 💡 세션 만료 검사 로직
    const loginTime = localStorage.getItem('loginTimestamp');
    if (loginTime) {
        const HOURS_LIMIT = 8;
        const LIMIT_MS = HOURS_LIMIT * 60 * 60 * 1000;
        if (Date.now() - parseInt(loginTime, 10) > LIMIT_MS) {
            alert("보안을 위해 로그아웃 되었습니다. 다시 로그인해주세요.");
            handleLogout();
            return;
        }
    }

    // 💡 [2026-12-05] 저장된 이름만 있고 실제 로그인(세션)이 끊겼으면 빈 화면 대신 로그인 화면으로
    if (loggedInManager) {
        let hasSession = true;
        try {
            const { data } = await _supabase.auth.getSession();
            hasSession = !!(data && data.session);
        } catch (e) { console.warn('세션 확인 실패(무시):', e); }
        if (!hasSession) {
            const keepAck = localStorage.getItem('smartAlertAck');
            ['managerName', 'managerRole', 'managerId', 'loginTimestamp'].forEach(k => localStorage.removeItem(k));
            if (keepAck) localStorage.setItem('smartAlertAck', keepAck);
            loggedInManager = null; loggedInRole = null; loggedInId = null;
            const msg = document.getElementById('login-msg');
            if (msg) msg.innerText = '로그인이 끊겼어요. 다시 로그인해 주세요.';
        }
    }

    if (!loggedInManager) {
        document.getElementById('login-section').style.display = 'flex';
        document.getElementById('admin-content').style.display = 'none';
        return;
    }
    document.getElementById('login-section').style.display = 'none';
    document.getElementById('admin-content').style.display = 'block';
    document.getElementById('welcome-msg').innerText = `${loggedInManager} 선생님, 환영합니다`;

    const dashboard = document.getElementById('dashboard');
    const summary = document.getElementById('status-summary');

    try {
        // 🌟 [타임머신 로직] 실제 시간과 사용자가 선택한 조회 시간을 분리!
        const now = new Date();
        const realToday = new Date(now.getTime() - (now.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
        const realPeriod = getCurrentPeriod();

        // 사용자가 달력으로 날짜를 안 골랐으면(null) 무조건 실제 오늘로 셋팅
        const today = window.__viewDate || realToday;
        const currentP = window.__viewPeriod || realPeriod;

        const isSunday = new Date(today).getDay() === 0;

        // 최근 7일 데이터도 '조회 기준일(today)'을 바탕으로 계산합니다.
        const viewDateObj = new Date(today + "T00:00:00");
        const start7d = new Date(viewDateObj);
        start7d.setDate(start7d.getDate() - 6);
        const start7dIso = new Date(start7d.getTime() - (start7d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];

        // 🌟 [타임머신 UI 장착] 헤더 부분에 달력과 교시 선택기 추가
        summary.innerHTML = `
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:10px; margin-bottom:15px;">

                <div style="display:flex; align-items:center; gap:8px;">
                    <input type="date" value="${today}" onchange="window.__changeViewDate(this.value)" style="padding:6px 10px; border-radius:6px; border:1px solid #bdc3c7; font-weight:bold; color:#2c3e50; font-size:15px; outline:none; cursor:pointer;">

                    <select onchange="window.__changeViewPeriod(this.value)" style="padding:6px 10px; border-radius:6px; border:1px solid #bdc3c7; font-weight:bold; color:#2c3e50; font-size:15px; outline:none; cursor:pointer;">
                        ${[1,2,3,4,5,6,7,8].map(p => `<option value="${p}" ${p == currentP ? 'selected' : ''}>${p}교시</option>`).join('')}
                    </select>

                    <span style="font-size:18px; font-weight:bold; color:#2c3e50; margin-left:4px;">현황판</span>

                    ${(today !== realToday || String(currentP) !== String(realPeriod)) ?
                        `<button onclick="window.__resetViewDate()" style="padding:5px 10px; background:#e74c3c; color:#fff; border:none; border-radius:4px; font-weight:bold; font-size:12px; cursor:pointer; box-shadow:0 2px 4px rgba(0,0,0,0.1); margin-left:8px; transition:0.2s;" onmouseover="this.style.background='#c0392b'" onmouseout="this.style.background='#e74c3c'">현재 시간으로 복귀 ↩</button>`
                        : ''
                    }
                </div>

                <div style="display:flex; gap:5px; background:#eee; padding:4px; border-radius:8px;">
                    <button onclick="window.__changeSort('name')" style="padding:6px 15px; border-radius:6px; border:none; cursor:pointer; font-size:13px; font-weight:bold; transition:0.2s; ${window.__currentSortMode==='name'?'background:#2c3e50; color:white;':'background:transparent; color:#7f8c8d;'}">이름순</button>
                    <button onclick="window.__changeSort('seat')" style="padding:6px 15px; border-radius:6px; border:none; cursor:pointer; font-size:13px; font-weight:bold; transition:0.2s; ${window.__currentSortMode==='seat'?'background:#2c3e50; color:white;':'background:transparent; color:#7f8c8d;'}">자리순</button>

                    ${(loggedInId === 'admin_4F' || loggedInRole === 'super') ? `<button onclick="window.__changeSort('teacher')" style="padding:6px 15px; border-radius:6px; border:none; cursor:pointer; font-size:13px; font-weight:bold; transition:0.2s; ${window.__currentSortMode==='teacher'?'background:#2c3e50; color:white;':'background:transparent; color:#7f8c8d;'}">담임별</button>` : ''}

                    <button id="dashboard-fold-btn" onclick="window.__toggleDashboard()" style="padding:6px 15px; border-radius:6px; border:none; cursor:pointer; font-size:13px; font-weight:bold; transition:0.2s; background:#7f8c8d; color:white; margin-left:10px;">바둑판 접기 ⬆</button>
                </div>
            </div>

            <!-- 💡 [신규] 학생 검색 + 현재 교시 출결 요약 -->
            <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin-bottom:15px;">
                <input id="dash-search" type="search" autocomplete="off" placeholder="🔍 이름 또는 좌석 검색" title="1명만 남으면 Enter로 바로 열기, Esc로 지우기" value="${window.__escAttr(window.__searchTerm)}" oninput="window.__setDashSearch(this.value)" onkeydown="window.__dashSearchKey(event)" style="flex:0 1 300px; min-width:200px; padding:8px 12px; border:1px solid #bdc3c7; border-radius:8px; font-size:14px; outline:none;">
                <span style="font-size:13px; font-weight:bold; color:#2c3e50;">${currentP}교시 출결</span>
                <div id="period-summary" style="display:flex; gap:6px; flex-wrap:wrap;"></div>
                <span id="dash-filter-info" style="font-size:12px; color:#7f8c8d;"></span>
            </div>
        `;

        // 💡 [버그 수정] 학생이 1000명을 넘으면 잘리던 문제 → 나눠 받기
        const makeStudentQuery = (opts) => {
            let query = _supabase.from('student').select('*', opts).order('student_id', { ascending: true });
            if (loggedInId === 'admin_4F') {
                query = query.ilike('seat_no', '4-%');
            }
            else if (loggedInRole !== 'super') {
                query = query.eq('teacher_name', loggedInManager);
            }
            return query;
        };

        const [resStudents, resAtt, resSleep, resMove, resEduRaw, resSurvey] = await Promise.all([
            window.__fetchAllPages(makeStudentQuery, 'student'),
            // 💡 [속도 개선] 출결은 "지난 7일 ~ 조회일"까지만, 현황판에 쓰는 5칸만 받기
            //    (조회일 이후 데이터는 아래 계산에서 원래도 버리고 있었음)
            window.__fetchRecentData('attendance', 'attendance_date', start7dIso, today, 'student_id,attendance_date,period,status_code,memo'),
            window.__fetchRecentData('sleep_log', 'sleep_date', start7dIso),
            window.__fetchRecentData('move_log', 'move_date', start7dIso),
            window.__fetchAllEduScores(),
            window.__fetchRecentData('survey_log', 'survey_date', start7dIso)
        ]);

        window.__allStudentsData = resStudents.data; // 💡 원클릭 상세 조회를 위해 전체 학생 명단 보관

        const processedEduData = window.__processEduScores(resEduRaw.data);
        let students = resStudents.data.filter(s => s.name && s.name !== '배정금지');

        if (window.__currentSortMode === 'name') {
            students.sort((a, b) => a.name.localeCompare(b.name, 'ko'));
        } else if (window.__currentSortMode === 'teacher') {
            // 💡 [신규] 담임별 정렬 로직
            students.sort((a, b) => {
                const tA = a.teacher_name || '미배정';
                const tB = b.teacher_name || '미배정';
                if (tA === tB) return a.name.localeCompare(b.name, 'ko'); // 같은 반이면 이름순 정렬
                return tA.localeCompare(tB, 'ko');
            });
        } else {
            students.sort((a, b) => a.seat_no.localeCompare(b.seat_no, undefined, {numeric: true}));
        }

        window.__dashboardItems = students.map(s => ({ seat: s.seat_no, studentId: s.student_id, name: s.name, teacher: s.teacher_name, className: s.class_name }));

        dashboard.innerHTML = '';
        const curPInt = parseInt(currentP, 10);

        window.__currentTeacherLabel = null;
        let teacherIdx = 0; // 💡 [신규] 반별로 고유 번호를 매겨서 묶기 위한 변수

        // 🚨 [스마트 기능] 숨김 기록 확인 함수
        const ackData = JSON.parse(localStorage.getItem('smartAlertAck') || '{}');
        const checkAlertStatus = (studentId, category, currentValue) => {
            const ack = ackData[`${studentId}_${category}`];
            if (!ack) return true;

            const SEVEN_DAYS = 7 * 24 * 60 * 60 * 1000;
            if (Date.now() - ack.timestamp > SEVEN_DAYS) return true;
            if (currentValue > ack.valueAtAck) return true; // 💡 더 나빠지면 강제 재소환!

            return false;
        };

        // 🚨 알림판 리스트 및 📦 보관함 리스트
        let alertEdu = [], alertAbs = [], alertLate = [], alertSleep = [], alertNoReturn = [];
        let ackedList = []; // 확인 완료된 학생 보관함

        const pushAlert = (condition, list, val, unit, cat, catLabel, s) => {
            if (condition) {
                const item = { id: s.student_id, name: s.name, val: val, unit: unit, cat: cat, catLabel: catLabel };
                if (checkAlertStatus(s.student_id, cat, val)) list.push(item);
                else ackedList.push(item); // 숨김 처리된 학생은 보관함으로 이동
            }
        };

        // 💡 [속도 개선] 학생마다 전체 배열을 뒤지지 않도록 학번별로 미리 묶어둠 (순서는 그대로 유지)
        const groupById = (arr) => {
            const m = new Map();
            (arr || []).forEach(x => { const k = x.student_id; if (!m.has(k)) m.set(k, []); m.get(k).push(x); });
            return m;
        };
        const attById = groupById(resAtt.data), sleepById = groupById(resSleep.data), moveById = groupById(resMove.data);
        const surveyById = groupById(resSurvey.data), eduById = groupById(processedEduData);

        const cardsHtml = []; // 💡 [속도 개선] 카드를 모았다가 마지막에 한 번만 그림
        const statusCounts = {}; // 💡 [신규] 현재 교시 출결 상태별 인원

        students.forEach(s => {
            const stAtts7d = attById.get(s.student_id) || [];
            const stSleep7d = sleepById.get(s.student_id) || [];
            const stMove7d = window.__processMoveLogs(moveById.get(s.student_id) || []);
            const stSurvey7d = surveyById.get(s.student_id) || [];
            const stEduAll = eduById.get(s.student_id) || [];

            const stAttsToday = stAtts7d.filter(a => a.attendance_date === today);
            const att = stAttsToday.find(a => String(a.period) === String(currentP));

            let schedMap7d = {};
            stEduAll.forEach(ed => {
                if (ed.score_date >= start7dIso && ed.score_date <= today && ed.reason.includes('지각')) {
                    const sp = window.__getPeriodFromTime(ed.score_time);
                    if (!schedMap7d[ed.score_date]) schedMap7d[ed.score_date] = {};
                    schedMap7d[ed.score_date][sp] = schedMap7d[ed.score_date][sp] ? schedMap7d[ed.score_date][sp] + ` / ${ed.display_reason}` : ed.display_reason;
                }
            });
            stSurvey7d.forEach(sv => {
    const dStr = sv.survey_date;
    const timeType = sv.arrival_time_type || "";
    let reason = sv.reason ? sv.reason.split('(')[0].trim() : ''; // 💡 사유(학원, 병원 등) 추출 추가
    let startP = 0, endP = 0;

    if (timeType.includes("결석")) { startP = 1; endP = 8; } else if (timeType.includes("오전")) { startP = 1; endP = 3; } else if (timeType.includes("오후")) { startP = 1; endP = 6; } else if (timeType.includes("야간") || timeType.includes("저녁")) { startP = 1; endP = 7; }

    if (startP > 0) {
        if (!schedMap7d[dStr]) schedMap7d[dStr] = {};
        for(let p=startP; p<=endP; p++) {
            // 💡 사유가 있으면 [설문] 학원 형태로, 없으면 [설문]만 출력
            schedMap7d[dStr][p] = reason ? `[설문] ${reason}` : `[설문]`;
        }
    }
});
            stMove7d.forEach(mv => {
                // 💡 [추가] 화장실 가거나, '취소'된 일정은 스케줄 칸을 차지하지 않도록 무시!
                if (mv.reason === "화장실/정수기") return;

                const dStr = mv.target_date; // 🌟 move_date 대신 target_date 사용
                let rp = parseInt(mv.return_period, 10) || 0;
                if (mv.return_period === "복귀안함") rp = 8;

                const sp = window.__getPeriodFromTime(mv.target_time);

                if (mv.reason.includes("상담") || String(mv.return_period).includes("-")) {
                    rp = sp;
                }

                if (rp > 8) rp = 8;

                if (rp > 0) {
                    const start = sp > 0 ? sp : rp;
                    if (!schedMap7d[dStr]) schedMap7d[dStr] = {};
                    for(let p=start; p<=rp; p++) schedMap7d[dStr][p] = schedMap7d[dStr][p] ? schedMap7d[dStr][p] + ` / ${mv.reason}` : mv.reason;
                }
            });

            // 💡 [추가] 배지 띄울 때도 '취소'된 기록은 대상에서 제외!
            const movesTodayList = stMove7d.filter(ml => ml.target_date === today && ml.reason !== "화장실/정수기");
            movesTodayList.sort((a, b) => (b.move_time || "").localeCompare(a.move_time || "")); // 최신순(내림차순) 정렬

            let validMove = "";
            for (let mv of movesTodayList) {
                let rp = parseInt(mv.return_period, 10) || 0;
                if (mv.return_period === "복귀안함") rp = 8;
                const sp = window.__getPeriodFromTime(mv.target_time);

                // 💡 [핵심 추가 2] 상담이거나, 복귀 교시에 날짜(-)가 잘못 입력된 경우 무조건 시작 교시 1칸으로 고정!
                if (mv.reason.includes("상담") || String(mv.return_period).includes("-")) {
                    rp = sp;
                }

                if (rp > 8) rp = 8;

                // 지금 현재 교시(curPInt)가 이동 시작교시(sp) ~ 복귀교시(rp) 사이에 있다면?
                if (curPInt >= sp && curPInt <= rp) {
                    validMove = mv.reason;
                    break;
                }
            }

            let abs7dCount = 0, late7dCount = 0, todayAbsenceCount = 0;

            stAtts7d.forEach(a => {
                const isToday = a.attendance_date === today;
                if (a.attendance_date > today || (isToday && parseInt(a.period, 10) > currentP)) return;
                if (new Date(a.attendance_date).getDay() === 0) return;

                const p = parseInt(a.period, 10);
                const extraMemo = schedMap7d[a.attendance_date]?.[p] || '';
                const baseMemo = a.memo ? a.memo.trim() : '';
                const combinedMemo = extraMemo || (baseMemo !== '-' ? baseMemo : '');

                const isLate = a.status_code === '2' || extraMemo.includes('지각') || baseMemo.includes('지각');
                const hasValidMemo = combinedMemo !== '';
                const isExcused = (a.status_code === '3') && !isLate && hasValidMemo;
                const isAbs = (a.status_code === '3') && !isLate && !isExcused;

                if (isLate) late7dCount++;
                if (isAbs) {
                    abs7dCount++;
                    if (isToday && p < curPInt) todayAbsenceCount++;
                }
            });

            const sleep7dCount = stSleep7d.reduce((sum, sl) => sum + sl.count, 0);
            const noReturn7dCount = stMove7d.filter(m => m.return_period === '복귀안함').length;
            const totalEduScore = stEduAll.reduce((sum, el) => sum + el.calculated_score, 0);

            // 🚨 스마트 배분 (위험/경고 명단 vs 보관함)
            pushAlert(totalEduScore >= 10, alertEdu, totalEduScore, '점', 'edu', '벌점', s);
            pushAlert(abs7dCount >= 3, alertAbs, abs7dCount, '회', 'abs', '결석', s);
            pushAlert(late7dCount >= 2, alertLate, late7dCount, '회', 'late', '지각', s);
            pushAlert(sleep7dCount >= 3, alertSleep, sleep7dCount, '회', 'sleep', '취침', s);
            pushAlert(noReturn7dCount >= 3, alertNoReturn, noReturn7dCount, '회', 'noreturn', '복귀안함', s);

            // --- 당일 바둑판 카드 그리기 ---
            const todaySleep = stSleep7d.filter(sl => sl.sleep_date === today).reduce((acc, cur) => acc + (cur.count || 1), 0);
            const todayRestroomCount = stMove7d.filter(ml => ml.move_date === today && ml.reason === "화장실/정수기").length;

            let latePeriods = new Set();
            if (!isSunday) {
                stAttsToday.forEach(a => { if (a.status_code === '2' || (a.memo && a.memo.includes('지각'))) latePeriods.add(String(a.period)); });
                stEduAll.filter(el => el.score_date === today && el.reason.includes('지각')).forEach(el => {
                    const sp = window.__getPeriodFromTime(el.score_time); if (sp) latePeriods.add(String(sp));
                });
            }
            const todayLateCount = latePeriods.size;

            let surveyReason = "";
            if (schedMap7d[today]?.[curPInt]?.includes('[설문]')) {
                // 💡 화장실 등 다른 사유와 섞여 있을 경우를 대비해 [설문]이 포함된 텍스트 덩어리만 정확히 뽑아냅니다.
                surveyReason = schedMap7d[today][curPInt].split(' / ').find(item => item.includes('[설문]')).trim();
            }
            let status = "미입력", sub = "", color = "none", code = att ? att.status_code : "";
            const memoStr = (att && att.memo && att.memo !== '-') ? att.memo.trim() : "";

            // 💡 [수정된 우선순위 로직 - 결석 사유 유지 버전]
let subItems = [];
if (validMove) subItems.push(validMove);
if (surveyReason) subItems.push(surveyReason);
// 메모 내용이 이동/설문 텍스트와 완벽히 겹치지 않을 때만 추가 (중복 방지)
if (memoStr && !subItems.includes(memoStr)) subItems.push(memoStr);
let combinedSub = subItems.join(' / ');

// 1. 출석(1) 또는 지각(2)인 경우 👉 학원에 온 상태 (메인: 출결, 서브: 전체 스케줄 띠지)
if (code === "1" || code === "2") {
    status = code === "1" ? "출석" : "지각";
    color = code;
    sub = combinedSub;
}
// 2. 결석(3)이거나 미입력인 경우 👉 학원에 없는 상태 (기존 로직 유지: 사유가 메인 배지)
else {
    if (validMove) {
        status = validMove;
        color = "move";
        sub = memoStr; // 이동이 메인, 메모는 서브
    }
    else if (surveyReason) {
        status = surveyReason;
        color = "schedule";
        sub = memoStr; // 설문이 메인, 메모는 서브
    }
    else if (memoStr) {
        status = memoStr;
        color = "schedule";
        sub = "";
    }
    else {
        status = code === "3" ? "결석" : "미입력";
        color = code || "none";
        sub = "";
    }
}
            let absBadge = '';
            if (todayAbsenceCount >= 6) absBadge = `<span style="background:#e74c3c; color:#fff; padding:2px 6px; border-radius:4px; font-size:12px; font-weight:900;">❌위험(${todayAbsenceCount})</span>`;
            else if (todayAbsenceCount >= 3) absBadge = `<span style="background:#e67e22; color:#fff; padding:2px 6px; border-radius:4px; font-size:12px; font-weight:bold;">❌경고(${todayAbsenceCount})</span>`;
            else if (todayAbsenceCount > 0) absBadge = `<span style="background:#fadedb; color:#e74c3c; padding:1px 4px; border-radius:3px; font-size:12px; font-weight:bold;">❌${todayAbsenceCount}</span>`;

            let sleepBadge = '';
            if (todaySleep >= 6) sleepBadge = `<span style="background:#c0392b; color:#fff; padding:2px 6px; border-radius:4px; font-size:12px; font-weight:900;">💤위험(${todaySleep})</span>`;
            else if (todaySleep >= 3) sleepBadge = `<span style="background:#f39c12; color:#fff; padding:2px 6px; border-radius:4px; font-size:12px; font-weight:bold;">💤경고(${todaySleep})</span>`;
            else if (todaySleep > 0) sleepBadge = `<span style="background:#ffeaa7; color:#d35400; padding:1px 4px; border-radius:3px; font-size:12px;">💤${todaySleep}</span>`;

            let eduBadge = '';
            if (totalEduScore >= 15) eduBadge = `<span style="background:#6c3483; color:#fff; padding:2px 6px; border-radius:4px; font-size:12px; font-weight:900;">🚨위험(${totalEduScore})</span>`;
            else if (totalEduScore >= 10) eduBadge = `<span style="background:#af7ac5; color:#fff; padding:2px 6px; border-radius:4px; font-size:12px; font-weight:bold;">🚨경고(${totalEduScore})</span>`;
            else if (totalEduScore > 0) eduBadge = `<span style="background:#fab1a0; color:#c0392b; padding:1px 4px; border-radius:3px; font-size:12px;">🚨${totalEduScore}</span>`;

            // 💡 담임별 정렬일 때 꽉 차는 그룹 헤더(구분선) 삽입! (클릭 토글 기능 추가)
            if (window.__currentSortMode === 'teacher' && window.__currentTeacherLabel !== s.teacher_name) {
                window.__currentTeacherLabel = s.teacher_name || '미배정';
                teacherIdx++; // 새로운 반이 나올 때마다 번호 1 증가
                const tCount = students.filter(x => (x.teacher_name || '미배정') === window.__currentTeacherLabel).length;

                cardsHtml.push(`
                    <div data-group-header="teacher-group-${teacherIdx}" onclick="window.__toggleTeacherGroup('teacher-group-${teacherIdx}')" style="grid-column: 1 / -1; cursor:pointer; background:#34495e; color:#fff; padding:8px 15px; border-radius:8px; font-weight:bold; font-size:14px; margin-top:15px; margin-bottom:5px; display:flex; justify-content:space-between; align-items:center; box-shadow:0 2px 4px rgba(0,0,0,0.1); transition:0.2s;" onmouseover="this.style.background='#2c3e50'" onmouseout="this.style.background='#34495e'">
                        <span style="display:flex; align-items:center; gap:8px;">
                            👨‍🏫 ${window.__currentTeacherLabel} 선생님 반
                            <span style="font-size:11px; font-weight:normal; opacity:0.7; background:rgba(0,0,0,0.2); padding:2px 6px; border-radius:4px;">클릭하여 접기/펴기</span>
                        </span>
                        <div style="display:flex; align-items:center; gap:10px;">
                            <span style="background:rgba(255,255,255,0.2); padding:2px 10px; border-radius:12px; font-size:12px;">총 ${tCount}명</span>
                            <span id="icon-teacher-group-${teacherIdx}" style="font-size:12px; transition:transform 0.3s; transform:rotate(0deg);">▼</span>
                        </div>
                    </div>
                `);
            }

            // 💡 [신규] 카드 껍데기에 반별 고유 클래스(teacher-group-번호)를 붙여줍니다.
            const groupClass = window.__currentSortMode === 'teacher' ? `teacher-group-${teacherIdx}` : '';

            statusCounts[color] = (statusCounts[color] || 0) + 1;

            cardsHtml.push(`
                <div class="card status-${color} ${groupClass}" data-sid="${window.__escAttr(s.student_id)}" data-name="${window.__escAttr(s.name)}" data-seat="${window.__escAttr(s.seat_no)}" data-status="${window.__escAttr(color)}" style="position:relative; cursor:pointer; transition: opacity 0.2s, transform 0.2s;" onclick="window.__loadStudentDetail(window.__dashboardItems.find(x => x.studentId === '${s.student_id}'))">
                    <div class="seat" style="font-size:11px; opacity:0.7;">${window.__esc(s.seat_no)}</div>
                    <div class="name" style="font-size:18px; margin: 5px 0;">${window.__esc(s.name)}</div>
                    <div class="status-badge badge-${color}" style="font-size:13px; font-weight:900; display: inline-block; max-width: 140px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; vertical-align: middle; line-height: 1.4; padding: 2px 8px; margin: 2px auto;">
                        ${status}
                    </div>
                    ${sub ? `<div style="font-size:11px; color:#2c3e50; font-weight:bold; margin-top:4px; background:rgba(0,0,0,0.05); padding:2px 6px; border-radius:4px;">${sub}</div>` : ''}
                    <div style="display:flex; gap:3px; margin-top:5px; justify-content:center; flex-wrap:wrap;">
                        ${absBadge}
                        ${todayLateCount > 0 ? `<span style="background:#fef5e7; color:#e67e22; padding:1px 4px; border-radius:3px; font-size:12px; font-weight:bold;">⏰${todayLateCount}</span>` : ''}
                        ${todayRestroomCount > 0 ? `<span style="background:#e0f7fa; color:#0097a7; padding:1px 4px; border-radius:3px; font-size:12px; font-weight:bold;">💧${todayRestroomCount}</span>` : ''}
                        ${sleepBadge}
                        ${eduBadge}
                    </div>
                </div>
            `);
        });

        dashboard.innerHTML = cardsHtml.join(''); // 💡 [속도 개선] 바둑판을 한 번에 그림
        window.__periodCounts = statusCounts;
        window.__renderPeriodSummary();
        window.__applyDashboardFilter();

        // 🚨 알림판 UI 렌더러 (이름 클릭 🔗 연동)
        const buildAlertRow = (title, icon, items, color, bgColor) => {
            if (items.length === 0) return '';
            return `
                <div style="background:${bgColor}; border-left:5px solid ${color}; border-radius:8px; padding:12px 18px; margin-bottom:10px; display:flex; align-items:flex-start; gap:12px; box-shadow:0 2px 8px rgba(0,0,0,0.04);">
                    <div style="font-weight:900; color:${color}; font-size:14px; white-space:nowrap; min-width:140px;">${icon} ${title}</div>
                    <div style="font-size:13px; color:#2c3e50; line-height:1.6; flex:1; display:flex; flex-wrap:wrap; gap:6px;">
                        ${items.map(i => `
                            <span id="alert-badge-${i.id}-${i.cat}" style="background:rgba(255,255,255,0.7); border:1px solid rgba(0,0,0,0.05); padding:4px 10px; border-radius:15px; display:inline-flex; align-items:center; gap:4px; font-weight:bold; box-shadow:0 1px 2px rgba(0,0,0,0.02); transition:0.2s;">
                                <a href="javascript:void(0);" onclick="window.__openDetailFromAlert('${i.id}')" style="color:inherit; text-decoration:underline; text-underline-offset:2px;">${window.__esc(i.name)}</a>
                                <span style="color:#e74c3c;">(${i.val}${i.unit})</span>
                                <span onclick="window.__ackAlert('${i.id}', '${i.cat}', ${i.val})" title="확인 완료 (7일 숨김)" style="cursor:pointer; margin-left:2px; font-size:11px; opacity:0.4; transition:0.2s;" onmouseover="this.style.opacity='1'" onmouseout="this.style.opacity='0.4'">✅</span>
                            </span>
                        `).join('')}
                    </div>
                </div>
            `;
        };

        let alertHtml = '';
        alertHtml += buildAlertRow('누적 벌점 주의', '🚨', alertEdu, '#8e44ad', '#f4ecf7');
        alertHtml += buildAlertRow('최근 결석 주의 (7일)', '❌', alertAbs, '#e74c3c', '#fdedec');
        alertHtml += buildAlertRow('최근 지각 주의 (7일)', '⏰', alertLate, '#e67e22', '#fef5e7');
        alertHtml += buildAlertRow('최근 취침 주의 (7일)', '💤', alertSleep, '#f39c12', '#fcf3cf');
        alertHtml += buildAlertRow('복귀 안 함 주의 (7일)', '🚶', alertNoReturn, '#27ae60', '#e9f7ef');

        // 📦 보관함 UI 렌더러
        let ackedHtml = '';
        if (ackedList.length > 0) {
            ackedHtml = `
                <div style="margin-top: 15px; padding-top: 15px; border-top: 1px dashed #bdc3c7;">
                    <div onclick="const el = document.getElementById('acked-alert-list'); el.style.display = el.style.display === 'none' ? 'flex' : 'none';" style="cursor:pointer; color:#7f8c8d; font-size:13px; font-weight:bold; display:flex; align-items:center; gap:5px; transition:0.2s;" onmouseover="this.style.color='#2c3e50'" onmouseout="this.style.color='#7f8c8d'">
                        ▶ ✔️ 확인 완료된 학생 보관함 펼치기 (${ackedList.length}건)
                    </div>
                    <div id="acked-alert-list" style="display:none; flex-wrap:wrap; gap:8px; margin-top:12px; padding:15px; background:#f8f9fa; border-radius:8px; border:1px solid #ecf0f1; box-shadow:inset 0 2px 4px rgba(0,0,0,0.02);">
                        ${ackedList.map(i => `
                            <span style="background:#fff; border:1px solid #dee2e6; padding:4px 12px; border-radius:15px; display:inline-flex; align-items:center; gap:4px; font-size:12px; color:#7f8c8d; box-shadow:0 1px 2px rgba(0,0,0,0.02);">
                                <span style="font-size:11px; background:#ecf0f1; padding:2px 6px; border-radius:4px; color:#95a5a6; margin-right:2px;">${i.catLabel}</span>
                                <a href="javascript:void(0);" onclick="window.__openDetailFromAlert('${i.id}')" style="color:#2c3e50; font-weight:bold; text-decoration:underline; text-underline-offset:2px;">${window.__esc(i.name)}</a>
                                <span style="opacity:0.8; color:#e74c3c; font-weight:bold;">(${i.val}${i.unit})</span>
                                <span onclick="window.__undoAlert('${i.id}', '${i.cat}')" title="숨김 해제 (원상복구)" style="cursor:pointer; margin-left:4px; font-size:12px; transition:0.2s;" onmouseover="this.style.color='#e74c3c'" onmouseout="this.style.color='#7f8c8d'">✕</span>
                            </span>
                        `).join('')}
                    </div>
                </div>
            `;
        }

        let alertContainer = document.getElementById('smart-alert-container');
        if (!alertContainer) {
            alertContainer = document.createElement('div');
            alertContainer.id = 'smart-alert-container';
            dashboard.parentNode.insertBefore(alertContainer, dashboard);
        }

        if (alertHtml || ackedHtml) {
            alertContainer.innerHTML = `
                <div style="margin-bottom:25px; padding:20px; background:#ffffff; border-radius:12px; box-shadow:0 4px 12px rgba(0,0,0,0.05); border:1px solid #ecf0f1;">
                    <div style="display:flex; justify-content:space-between; align-items:center;">
                        <h3 style="margin:0; color:#2c3e50; font-size:17px; display:flex; align-items:center; gap:8px;">📌 집중 관리 대상 (스마트 알림판)</h3>
                        <button id="smart-alert-toggle-btn" onclick="window.__toggleSmartAlert()" style="background:#7f8c8d; color:white; border:none; padding:6px 15px; border-radius:6px; font-weight:bold; font-size:12px; cursor:pointer; transition:0.2s;">알림판 접기 ⬆</button>
                    </div>
                    <div id="smart-alert-content" style="margin-top:15px;">
                        ${alertHtml}
                        ${ackedHtml}
                    </div>
                </div>
            `;
            alertContainer.style.display = 'block';
        } else {
            alertContainer.style.display = 'none';
        }

    } catch (err) { summary.innerText = "에러: " + err.message; }
}

window.__changeSort = function(mode) {
    window.__currentSortMode = mode;
    init();
};

window.__toggleDashboard = function() {
    const dashboard = document.getElementById('dashboard');
    const mainFoldBtn = document.getElementById('dashboard-fold-btn');
    const detailFoldBtn = document.getElementById('fold-button');

    if (dashboard.style.display === 'none') {
        dashboard.style.display = 'grid';
        if (mainFoldBtn) { mainFoldBtn.innerText = '바둑판 접기 ⬆'; mainFoldBtn.style.background = '#7f8c8d'; }
        if (detailFoldBtn) { detailFoldBtn.innerText = '바둑판 접기 ⬆'; detailFoldBtn.style.background = '#2c3e50'; }
    } else {
        dashboard.style.display = 'none';
        if (mainFoldBtn) { mainFoldBtn.innerText = '바둑판 펴기 ⬇'; mainFoldBtn.style.background = '#27ae60'; }
        if (detailFoldBtn) { detailFoldBtn.innerText = '바둑판 펴기 ⬇'; detailFoldBtn.style.background = '#27ae60'; }
    }
};

// 👇👇👇 [여기서부터 새로 추가!] 👇👇👇
// =========================================================
// 💡 [신규 기능] 스마트 알림판 접기/펴기 함수
// =========================================================
window.__toggleSmartAlert = function() {
    const content = document.getElementById('smart-alert-content');
    const btn = document.getElementById('smart-alert-toggle-btn');
    if (!content || !btn) return;

    if (content.style.display === 'none') {
        content.style.display = 'block';
        btn.innerText = '알림판 접기 ⬆';
        btn.style.background = '#7f8c8d'; // 회색
    } else {
        content.style.display = 'none';
        btn.innerText = '알림판 펴기 ⬇';
        btn.style.background = '#27ae60'; // 초록색
    }
};

// =========================================================
// 3. 학생 상세 페이지 로드 (스케줄 메모 = 공결 자동 인식 버전)
// =========================================================
window.__loadStudentDetail = async function(student) {
    if (!student || !student.studentId) return;
    // 💡 [버그 수정] 학생을 빠르게 바꿔 열 때 이전 학생 데이터가 섞이지 않도록 요청 번호 부여
    const mySeq = ++window.__detailSeq;

    let detailSection = document.getElementById('student-detail-section');
    if (!detailSection) {
        detailSection = document.createElement('div');
        detailSection.id = 'student-detail-section';
        detailSection.style.cssText = 'margin-top:40px; margin-bottom:60px; padding:25px; background:#f8f9fa; border-radius:12px; border:1px solid #dee2e6; box-shadow:0 8px 24px rgba(0,0,0,0.05);';
        document.getElementById('admin-content').appendChild(detailSection);
    }
    detailSection.style.display = 'block';
    detailSection.innerHTML = `<div style="text-align:center; padding:50px; font-size:18px; color:#7f8c8d;">⏳ <b>${window.__esc(student.name)}</b> 학생의 통합 데이터를 불러오는 중입니다...</div>`;
    detailSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    try {
        // 💡 1. resEdu -> resEduRaw 로 이름 변경
        const [resMove, resEduRaw, resSleep, resAtt, resSurvey] = await Promise.all([
            window.__fetchStudentRows('move_log', student.studentId),
            window.__fetchStudentRows('edu_score_log', student.studentId),
            window.__fetchStudentRows('sleep_log', student.studentId),
            window.__fetchAllAttendance(student.studentId), // 1000개 무제한 함수
            window.__fetchStudentRows('survey_log', student.studentId)
        ]);
        if (mySeq !== window.__detailSeq) return; // 그사이 다른 학생을 열었으면 그리지 않음

        // 💡 2. [에러 해결!] 여기서 교육점수를 헬퍼 함수에 통과시켜 processedEduData 변수를 만듭니다.
        const processedEduData = window.__processEduScores(resEduRaw.data);

        const now = new Date();
        const todayIso = new Date(now.getTime() - (now.getTimezoneOffset() * 60000)).toISOString().split('T')[0];

        const start7d = new Date(now);
        start7d.setDate(start7d.getDate() - 6);
        const start7dIso = new Date(start7d.getTime() - (start7d.getTimezoneOffset() * 60000)).toISOString().split('T')[0];

        const currentP = parseInt(getCurrentPeriod(), 10) || 0;

        const formatShortDate = (dateStr) => {
            const d = new Date(dateStr); const days = ['일','월','화','수','목','금','토'];
            return `${d.getMonth()+1}/${d.getDate()}(${days[d.getDay()]})`;
        };

        const getPeriodFromTime = (timeStr) => {
            if (!timeStr) return 1;
            const [h, m] = timeStr.split(':').map(Number); const t = h * 60 + m;
            if (t < 8*60+30) return 1; if (t < 10*60+10) return 2; if (t < 12*60+10) return 3;
            if (t < 14*60+30) return 4; if (t < 15*60+50) return 5; if (t < 17*60+30) return 6;
            if (t < 20*60+10) return 7; return 8;
        };

        // =========================================================================
        // 💡 요약 패널에서도 모달창처럼 모든 스케줄을 합쳐서 공결 판단
        // =========================================================================
        const schedMap = {};

        // 💡 3. 교육점수 (지각) 반영 시 resEdu.data 대신 processedEduData 사용
        processedEduData.forEach(ed => {
            if (ed.reason.includes('지각')) {
                const dStr = ed.score_date;
                const sp = getPeriodFromTime(ed.score_time);
                if (!schedMap[dStr]) schedMap[dStr] = {};
                schedMap[dStr][sp] = schedMap[dStr][sp] ? schedMap[dStr][sp] + ` / ${ed.display_reason}` : ed.display_reason;
            }
        });

        // 2. 설문(Survey) 스케줄 반영
        resSurvey.data.forEach(sv => {
    const dStr = sv.survey_date;
    const timeType = sv.arrival_time_type || "";
    let reason = sv.reason ? sv.reason.split('(')[0].trim() : ''; // 💡 여기도 사유 추출 추가
    let startP = 0, endP = 0;

    if (timeType.includes("결석")) { startP = 1; endP = 8; }
    else if (timeType.includes("오전")) { startP = 1; endP = 3; }
    else if (timeType.includes("오후")) { startP = 1; endP = 6; }
    else if (timeType.includes("야간") || timeType.includes("저녁")) { startP = 1; endP = 7; }

    if (startP > 0) {
        if (!schedMap[dStr]) schedMap[dStr] = {};
        const displayLabel = reason ? `[설문] ${reason}` : `[설문]`; // 💡 라벨 생성 로직 분리
        for(let p=startP; p<=endP; p++) {
            schedMap[dStr][p] = schedMap[dStr][p] ? schedMap[dStr][p] + ` / ${displayLabel}` : displayLabel;
        }
    }
});

        // 3. 이동(Move) 스케줄 반영 (복귀안함 등)
const processedMoveData = window.__processMoveLogs(resMove.data);
processedMoveData.forEach(mv => {
    if (mv.reason === "화장실/정수기") return;

    const dStr = mv.target_date; // 🌟 move_date 대신 target_date 사용
            let rp = parseInt(mv.return_period, 10) || 0;
            if (mv.return_period === "복귀안함") rp = 8;

            const sp = getPeriodFromTime(mv.target_time);

            if (mv.reason.includes("상담") || String(mv.return_period).includes("-")) {
                rp = sp;
            }

            if (rp > 8) rp = 8;

            if (!schedMap[dStr]) schedMap[dStr] = {};
            if (rp > 0) {
                const start = sp > 0 ? sp : rp;
                for(let p=start; p<=rp; p++) schedMap[dStr][p] = mv.reason;
            } else {
                const targetP = sp > 0 ? sp : 1;
                schedMap[dStr][targetP] = schedMap[dStr][targetP] ? schedMap[dStr][targetP] + ` / ${mv.reason}` : mv.reason;
            }
        });

        let totalAtt = 0, totalLate = 0, totalAbs = 0, totalExcused = 0;
        let att7d = 0, late7d = 0, abs7d = 0, excused7d = 0;
        const recentAbsences = [];

        resAtt.data.forEach(a => {
            if (a.attendance_date > todayIso || (a.attendance_date === todayIso && parseInt(a.period, 10) > currentP)) return;
            if (new Date(a.attendance_date).getDay() === 0) return; // 일요일 제외

            const p = parseInt(a.period, 10);

            // 종합 스케줄 맵(설문, 이동, 교육점수)에서 해당 교시의 메모가 있는지 확인
            const extraMemo = schedMap[a.attendance_date]?.[p] || '';
            const baseMemo = a.memo ? a.memo.trim() : '';
            const combinedMemo = extraMemo || (baseMemo !== '-' ? baseMemo : '');

            const hasEduLate = extraMemo.includes('지각');
            const hasMemoLate = baseMemo.includes('지각');
            const isLate = (a.status_code === '2') || hasEduLate || hasMemoLate;

            // 💡 [핵심 수정 로직] 결석(3)이면서, DB메모 또는 설문/이동 스케줄(combinedMemo)이 존재하면 공결로 인정!
            const hasValidMemo = combinedMemo !== '';
            const isExcused = (a.status_code === '3') && !isLate && hasValidMemo;

            const isAtt = (a.status_code === '1');
            const isAbs = (a.status_code === '3') && !isLate && !isExcused; // 진정한 무단결석만 남김

            let finalType = '';
            if (isExcused) finalType = 'excused';
            else if (isLate) finalType = 'late';
            else if (isAbs) finalType = 'abs';
            else if (isAtt) finalType = 'att';

            // =========================================================================
            // 💡 [여기까지 교체] 하단의 누적 카운트 로직(totalAtt++ 등)은 그대로 두시면 됩니다.
            // =========================================================================

            // 전체 카운트 누적
            if (finalType === 'att') totalAtt++;
            if (finalType === 'late') totalLate++;
            if (finalType === 'excused') totalExcused++;
            if (finalType === 'abs') {
                totalAbs++;
                if (recentAbsences.length < 3) recentAbsences.push(a);
            }

            // 7일 카운트 누적
            if (a.attendance_date >= start7dIso && a.attendance_date <= todayIso) {
                if (finalType === 'att') att7d++;
                if (finalType === 'late') late7d++;
                if (finalType === 'excused') excused7d++;
                if (finalType === 'abs') abs7d++;
            }
        });

        // 공결(excused)은 출석률 모수에서 완전히 제외
        const totalCount = totalAtt + totalLate + totalAbs;
        const count7d = att7d + late7d + abs7d;

        const attRate = totalCount > 0 ? Math.round((totalAtt / totalCount) * 100) : 100;
        const attRate7d = count7d > 0 ? Math.round((att7d / count7d) * 100) : 100;

        const attRate7dColor = attRate7d >= 90 ? '#2ecc71' : (attRate7d >= 70 ? '#f39c12' : '#e74c3c');

        let restroom7d = 0, noReturn7d = 0;
        resMove.data.forEach(m => {
            if (m.move_date >= start7dIso && m.move_date <= todayIso) {
                if (m.reason === "화장실/정수기") restroom7d++;
                if (m.return_period === "복귀안함") noReturn7d++;
            }
        });

        let sleepCount7d = 0;
        const sleepDaysSet = new Set();
        resSleep.data.forEach(s => {
            if (s.sleep_date >= start7dIso && s.sleep_date <= todayIso) {
                sleepCount7d += s.count; sleepDaysSet.add(s.sleep_date);
            }
        });

        const totalScore = processedEduData.reduce((sum, log) => sum + log.calculated_score, 0);

        const cardStyle = "background:#ffffff; padding:20px; border-radius:10px; border:1px solid #e2e6ea; position:relative; color:#2c3e50; box-shadow:0 2px 8px rgba(0,0,0,0.02);";
        const btnStyle = "position:absolute; right:20px; top:20px; background:#f1f2f6; color:#57606f; border:1px solid #dfe4ea; padding:5px 12px; border-radius:5px; font-size:12px; cursor:pointer; font-weight:bold;";

        let html = `
            <div style="border-bottom: 2px solid #e9ecef; padding-bottom: 20px; margin-bottom: 25px;">
                <div style="display:flex; justify-content:space-between; align-items:flex-start;">
                    <div>
                        <h2 style="margin: 0 0 10px 0; color: #2c3e50; font-size:24px;">${window.__esc(student.name)} ${attRate < 80 ? `<span style="font-size:14px; color:#e74c3c; background:rgba(231,76,60,0.1); padding:3px 8px; border-radius:4px; margin-left:10px;">🚨 출결위험 (${attRate}%)</span>` : ''}</h2>
                        <div style="color:#7f8c8d; font-size:14px; line-height:1.6;">
                            좌석: <b style="color:#34495e;">${window.__esc(student.seat)}</b> | 학번: <b style="color:#34495e;">${window.__esc(student.studentId)}</b> | 담임: <b style="color:#34495e;">${window.__esc(student.teacher)}</b>
                        </div>
                    </div>
                    <div style="display:flex; gap:10px;">
                        <button id="fold-button" onclick="window.__toggleDashboard()" style="background:#2c3e50; color:white; border:none; padding:8px 15px; border-radius:6px; font-weight:bold; cursor:pointer;">바둑판 접기 ⬆</button>
                        <button onclick="document.getElementById('student-detail-section').style.display='none'; document.getElementById('dashboard').style.display='grid'; document.getElementById('status-summary').style.display='block';" style="background:#7f8c8d; color:white; border:none; padding:8px 15px; border-radius:6px; font-weight:bold; cursor:pointer;">닫기 ✖</button>
                    </div>
                </div>
            </div>

            <div style="display: grid; grid-template-columns: repeat(auto-fit, minmax(100px, 1fr)); gap: 20px;">

                <div style="${cardStyle}">
                    <button style="${btnStyle}" onclick="window.__openDetailModal('attendance', ${window.__escAttr(JSON.stringify(String(student.studentId == null ? '' : student.studentId)))}, ${window.__escAttr(JSON.stringify(String(student.name == null ? '' : student.name)))})">상세</button>
                    <h4 style="margin: 0 0 15px 0; color: #2980b9; font-size:16px;">📅 출결 요약</h4>
                    <div style="margin-bottom:15px;">
                        <div style="display:flex; justify-content:space-between; font-weight:bold; color:#34495e; margin-bottom:8px;">
                            <span style="font-size:15px;">최근 7일 출석률</span><span style="color:${attRate7dColor}; font-size:18px;">${attRate7d}%</span>
                        </div>
                        <div style="width:100%; height:8px; background:#ecf0f1; border-radius:4px; margin-bottom:10px; overflow:hidden;"><div style="width:${attRate7d}%; height:100%; background:${attRate7dColor}; border-radius:4px;"></div></div>
                        <div style="display:flex; justify-content:space-between; font-size:13px; color:#7f8c8d; padding-bottom:15px; border-bottom:1px dashed #ecf0f1;">
                            <span>출석 <b style="color:#34495e;">${att7d}</b></span><span>지각 <b style="color:#f39c12;">${late7d}</b></span><span>결석 <b style="color:#e74c3c;">${abs7d}</b></span><span style="color:#bdc3c7;">공결 <b>${excused7d}</b></span>
                        </div>
                    </div>
                    <div style="margin-bottom:15px;">
                        <div style="display:flex; justify-content:space-between; font-weight:bold; color:#34495e; margin-bottom:8px;">
                            <span style="font-size:15px;">전체 누적 출석률</span><span style="color:#2980b9; font-size:16px;">${attRate}%</span>
                        </div>
                        <div style="display:flex; justify-content:space-between; font-size:13px; color:#7f8c8d; padding-bottom:15px; border-bottom:1px dashed #ecf0f1;">
                            <span>출석 <b style="color:#34495e;">${totalAtt}</b></span><span>지각 <b style="color:#f39c12;">${totalLate}</b></span><span>결석 <b style="color:#e74c3c;">${totalAbs}</b></span><span style="color:#bdc3c7;">공결 <b>${totalExcused}</b></span>
                        </div>
                    </div>
                    <div style="font-size:12px; color:#95a5a6; margin-bottom:8px;">최근 무단 결석:</div>
                    <ul style="margin:0; padding-left:15px; font-size:13px; color:#e74c3c; line-height:1.8;">
                        ${recentAbsences.length > 0 ? recentAbsences.map(a => `<li>${formatShortDate(a.attendance_date)} ${a.period}교시</li>`).join('') : '<li style="color:#95a5a6; list-style:none; margin-left:-15px;">최근 결석이 없습니다.</li>'}
                    </ul>
                </div>

                <div style="${cardStyle}">
                    <button style="${btnStyle}" onclick="window.__openDetailModal('move', ${window.__escAttr(JSON.stringify(String(student.studentId == null ? '' : student.studentId)))}, ${window.__escAttr(JSON.stringify(String(student.name == null ? '' : student.name)))})">상세</button>
                    <h4 style="margin: 0 0 15px 0; color: #27ae60; font-size:16px;">🚶 이동 요약 <span style="font-size:12px; color:#95a5a6; font-weight:normal;">(최근 7일)</span></h4>
                    <div style="margin-bottom:8px;">화장실 : <b>${restroom7d}회</b></div>
                    <div style="margin-bottom:15px; padding-bottom:15px; border-bottom:1px dashed #ecf0f1;">복귀 안함 : <b>${noReturn7d}회</b></div>
                    <div style="font-size:12px; color:#95a5a6; margin-bottom:8px;">최근 항목:</div>
                    <ul style="margin:0; padding:0; list-style:none; font-size:13px; line-height:1.8;">
                        ${resMove.data.slice(0,3).length > 0 ? resMove.data.slice(0,3).map(m => `<li><span style="color:#95a5a6; margin-right:8px;">${m.move_date.slice(5)}</span> <b>${m.reason}</b></li>`).join('') : '<li style="color:#95a5a6;">기록이 없습니다.</li>'}
                    </ul>
                </div>

                <div style="${cardStyle}">
                    <button style="${btnStyle}" onclick="window.__openDetailModal('sleep', ${window.__escAttr(JSON.stringify(String(student.studentId == null ? '' : student.studentId)))}, ${window.__escAttr(JSON.stringify(String(student.name == null ? '' : student.name)))})">상세</button>
                    <h4 style="margin: 0 0 15px 0; color: #8e44ad; font-size:16px;">💤 취침 요약</h4>
                    <div style="margin-bottom:8px;">최근 7일 취침일수: <b>${sleepDaysSet.size}일</b></div>
                    <div style="margin-bottom:15px; padding-bottom:15px; border-bottom:1px dashed #ecf0f1;">최근 7일 취침횟수: <b>${sleepCount7d}회</b></div>
                    <div style="font-size:12px; color:#95a5a6; margin-bottom:8px;">최근 항목:</div>
                    <ul style="margin:0; padding:0; list-style:none; font-size:13px; line-height:1.8;">
                        ${resSleep.data.slice(0,3).length > 0 ? resSleep.data.slice(0,3).map(s => `<li><span style="color:#95a5a6; margin-right:8px;">${s.sleep_date.slice(5)}</span> ${s.period}교시 <span style="color:#8e44ad; font-weight:bold;">(${s.count}회)</span></li>`).join('') : '<li style="color:#95a5a6;">기록이 없습니다.</li>'}
                    </ul>
                </div>

                <div style="${cardStyle}">
                    <button style="${btnStyle}" onclick="window.__openDetailModal('eduscore', ${window.__escAttr(JSON.stringify(String(student.studentId == null ? '' : student.studentId)))}, ${window.__escAttr(JSON.stringify(String(student.name == null ? '' : student.name)))})">상세</button>
                    <h4 style="margin: 0 0 15px 0; color: #e67e22; font-size:16px;">🚨 교육점수 요약</h4>
                    <div style="margin-bottom:15px; padding-bottom:15px; border-bottom:1px dashed #ecf0f1;">전체 누적점수: <b style="color:#d35400; font-size:18px;">${totalScore}점</b></div>
                    <div style="font-size:12px; color:#95a5a6; margin-bottom:8px;">최근 항목:</div>
                    <ul style="margin:0; padding:0; list-style:none; font-size:13px; line-height:1.8;">
                        ${processedEduData.slice(0,3).length > 0 ? processedEduData.slice(0,3).map(e => `<li><span style="color:#95a5a6; margin-right:8px;">${e.score_date.slice(5)}</span> <b>${e.display_reason}</b> <span style="color:#e74c3c; font-weight:bold;">(+${e.calculated_score})</span></li>`).join('') : '<li style="color:#95a5a6;">기록이 없습니다.</li>'}
                   </ul>
                </div>

            </div>

            <div id="grade-trend-container"></div>
            <div id="grade-summary-container"></div>
        `;
        detailSection.innerHTML = html;
        window.__loadGradeTrend(student, mySeq);

    } catch (err) {
        if (mySeq !== window.__detailSeq) return;
        detailSection.innerHTML = `<div style="color:#e74c3c; text-align:center; padding:30px;"><b>오류가 발생했습니다:</b><br>${err.message}</div>`;
    }
};

// =========================================================
// 4. 성적 요약 UI (버그 수정 완료)
// =========================================================
window.__loadGradeTrend = async function(student, seq) {
    window.__currentStudent = student; // 💡 상담용 성적표 · 반 전체 성적에서 씀
    window.__compareExam = null;       // 💡 학생이 바뀌면 비교 시험은 기본값(같은 종류 이전 시험)으로
    const mySeq = (seq === undefined) ? window.__detailSeq : seq;
    const trendContainer = document.getElementById('grade-trend-container');
    if (!trendContainer) return;
    try {
        // 💡 [속도 개선] 전체 모의고사 성적은 한 번 받으면 10분간 다시 받지 않음 (나눠 받기도 병렬로)
        const res = await window.__cachedFetch(window.__mockCache.scores, 'all', () =>
            window.__fetchAllPages(opts => _supabase
                .from('mock_scores')
                .select('*', opts)
                .order('created_at', { ascending: true })
                // 🚨 [원인 1 해결] 생성 시간이 똑같은 수천 개의 데이터가 꼬이지 않도록 id 정렬을 반드시 추가!
                .order('id', { ascending: true }), 'mock_scores'));
        if (res.error) throw res.error;
        if (mySeq !== window.__detailSeq) return; // 💡 그사이 다른 학생을 열었으면 무시
        const allScores = res.data || [];

        if (allScores.length === 0) return;

        window.__allMockScores = allScores;

        // 🚨 [원인 2 해결] 엑셀 업로드 시 섞여 들어간 보이지 않는 공백(" ")을 완벽하게 제거(.trim()) 후 비교
        window.__currentStudentScores = allScores.filter(s =>
            String(s.student_id || "").trim() === String(student.studentId || "").trim()
        );

        window.__currentStudentScores = window.__sortExamsInOrder(window.__currentStudentScores, allScores); // 💡 시험 순서대로
        window.__currentStudentClass = student.className || '';

        if (window.__currentStudentScores.length === 0) {
            trendContainer.innerHTML = '<div style="text-align:center; padding:40px; color:#95a5a6; background:#fff; border-radius:12px; border:1px solid #dee2e6; margin-top:20px;">등록된 성적 데이터가 없습니다.</div>';
            return;
        }

        window.__currentSummaryExam = window.__currentStudentScores[window.__currentStudentScores.length - 1].exam_label;
        window.__renderGradeSummaryUI();
        window.__loadGradeErrata(window.__currentSummaryExam);

        window.__currentGradeMode = 'pct'; window.__currentViewMode = 'graph';
        window.__renderGradeTrendUI();
    } catch (err) {
        console.error("성적 로드 에러:", err);
        if (mySeq !== window.__detailSeq) return;
        trendContainer.innerHTML = window.__gradeErrorBox('성적을 불러오지 못했습니다.', err);
    }
};

// 💡 [오류 안내] "분석 중..."에서 멈추지 않고 이유와 다시 시도 방법을 보여 줌
window.__gradeErrorBox = function(title, err) {
    const msg = err && err.message ? err.message : '';
    return `<div style="text-align:center; padding:25px; color:#c0392b; background:#fdf2f2; border:1px solid #f5c6cb; border-radius:10px; margin-top:20px; line-height:1.7;">
        <b>⚠️ ${window.__esc(title)}</b><br>
        <span style="font-size:13px; color:#7f8c8d;">인터넷 연결을 확인한 뒤 학생을 다시 눌러 주세요. 계속되면 로그아웃 후 다시 로그인해 주세요.</span>
        ${msg ? `<br><span style="font-size:11px; color:#95a5a6;">(${window.__esc(msg)})</span>` : ''}
    </div>`;
};

// =========================================================
// 💡 1. 성적 요약 UI (수시/정시 버튼 개편 및 출력 영역 분리)
// =========================================================
window.__renderGradeSummaryUI = function() {
    const container = document.getElementById('grade-summary-container');
    if (!container) return;
    const scores = window.__currentStudentScores;
    const optionsHtml = scores.map(s => `<option value="${window.__esc(s.exam_label)}" ${s.exam_label === window.__currentSummaryExam ? 'selected' : ''}>${window.__esc(s.exam_label)} 성적</option>`).join('');

    container.innerHTML = `
        <div style="background:#fff; padding:25px; border-radius:12px; border:1px solid #dee2e6; box-shadow:0 4px 6px rgba(0,0,0,0.02); margin-top:20px;">
            <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:15px; flex-wrap:wrap; gap:10px;">
                <div style="display:flex; align-items:center; gap:15px;">
                    <h4 style="margin:0; color:#2c3e50;">📊 성적 요약</h4>
                    <select onchange="window.__changeSummaryExam(this.value)" style="padding:6px 12px; border-radius:6px; border:1px solid #dee2e6; background:#f8f9fa; font-weight:bold; cursor:pointer;">${optionsHtml}</select>
                </div>
                <div style="display:flex; gap:8px;">
                    <button onclick="window.__openSusiSimulation()" style="background:#8e44ad; color:#fff; border:none; padding:8px 20px; border-radius:8px; font-weight:bold; font-size:14px; cursor:pointer; box-shadow:0 4px 6px rgba(0,0,0,0.1); transition:0.2s;">
                        🎓 수시 지원 시뮬레이션 보드 열기
                    </button>
                    <button onclick="window.__openUnivSimulation()" style="background:#1e272e; color:#fff; border:none; padding:8px 20px; border-radius:8px; font-weight:bold; font-size:14px; cursor:pointer; box-shadow:0 4px 6px rgba(0,0,0,0.1); transition:0.2s;">
                        🎯 정시 지원 시뮬레이션 보드 열기
                    </button>
                </div>
            </div>
            <div style="display:flex; flex-wrap:wrap; gap:8px; margin:-5px 0 15px;">
                <button onclick="window.__openClassOverview()" style="background:#fff; color:#2c3e50; border:1px solid #bdc3c7; padding:7px 16px; border-radius:8px; font-weight:bold; font-size:13px; cursor:pointer;">👥 반 전체 성적 보기</button>
                <button onclick="window.__openCounselReport()" style="background:#fff; color:#2c3e50; border:1px solid #bdc3c7; padding:7px 16px; border-radius:8px; font-weight:bold; font-size:13px; cursor:pointer;">🖨️ 상담용 성적표 (1장)</button>
                <button onclick="window.__reloadGrades()" title="새 시험을 올린 직후에 눌러 주세요 (평소엔 10분 동안 받아 둔 자료를 씀)" style="margin-left:auto; background:#fff; color:#7f8c8d; border:1px dashed #bdc3c7; padding:7px 14px; border-radius:8px; font-weight:bold; font-size:12px; cursor:pointer;">🔄 성적 새로 불러오기</button>
            </div>
            <div id="class-overview-area" style="display:none; margin-bottom:20px;"></div>

            <div id="grade-summary-table-area"></div>

            <div id="susi-simulation-area" style="display:none; margin-top:20px;"></div>
            <div id="univ-simulation-area" style="display:none; margin-top:20px;"></div>

            <div style="margin-top:30px; padding-top:25px; border-top:1px dashed #dee2e6;">
                <h4 style="margin:0 0 15px 0; color:#2c3e50;">🕸️ 취약 영역 분석 <span style="font-size:12px; color:#7f8c8d; font-weight:normal;">(점 클릭 시 세부영역 확인)</span></h4>
                <div id="vulnerability-area"><div style="text-align:center; color:#95a5a6; padding:20px;">데이터 분석 중...</div></div>
            </div>

            <div style="margin-top:25px; padding-top:20px; border-top:1px dashed #dee2e6;">
                <h4 style="margin:0 0 15px 0; color:#2c3e50;">🎯 정오표 상세 분석</h4>
                <div id="grade-errata-area"></div>
            </div>
        </div>
    `;
    window.__renderGradeSummaryTable();
};

// =========================================================
// 💡 [수퍼베이스 완벽 이식판] 정시 지원 시뮬레이션 보드 렌더러
// 🌟 (최종) 하극상 차단 + 터치 지원 툴팁 + 가산점 절대 % 변환
// 🌟 (추가) 동일 대학 내 본교(서울) ↔ 분교 정렬 순서 보정
// 🌟 (수정) 반영비 유불리(🟢/🔴) 배지 삭제 (백분위 모드 최적화)
// =========================================================
window.__openUnivSimulation = async function() {
    const area = document.getElementById('univ-simulation-area');
    if (area.style.display === 'block') { area.style.display = 'none'; return; }

    area.style.display = 'block';
    area.innerHTML = `<div style="text-align:center; padding:50px; background:#fff; color:#3498db; font-weight:bold; border-radius:12px; border:1px solid #dee2e6;">⏳ 마스터 배치표 데이터를 끝까지 불러오는 중입니다... (잠시만 기다려주세요)</div>`;

    const score = window.__currentStudentScores.find(s => s.exam_label === window.__currentSummaryExam) || {};
    const korPct = Number(score.kor_exp_pct) || 0;
    const mathPct = Number(score.math_exp_pct) || 0;
    const t1 = Number(score.tam1_exp_pct) || 0;
    const t2 = Number(score.tam2_exp_pct) || 0;

    let tamCount = 0, sciCount = 0, socCount = 0;
    const sciSubjs = ["물리학", "화학", "생명과학", "지구과학", "물리", "생명", "지학"];
    const socSubjs = ["생활과윤리", "생윤", "윤리와사상", "윤사", "한국지리", "한지", "세계지리", "세지", "동아시아사", "동사", "세계사", "세사", "경제", "정치와법", "정법", "사회문화", "사문"];

    const tam1Name = String(score.tam1_name || "").replace(/\s+/g, "");
    const tam2Name = String(score.tam2_name || "").replace(/\s+/g, "");

    if (t1 > 0) { tamCount++; if (sciSubjs.some(s => tam1Name.includes(s))) sciCount++; if (socSubjs.some(s => tam1Name.includes(s))) socCount++; }
    if (t2 > 0) { tamCount++; if (sciSubjs.some(s => tam2Name.includes(s))) sciCount++; if (socSubjs.some(s => tam2Name.includes(s))) socCount++; }

    const mathChoice = String(score.math_choice || "").replace(/\s+/g, "");
    const mathType = (mathChoice.includes("미적") || mathChoice.includes("기하")) ? "미기" : "확통";
    const tamType = (sciCount > 0 && socCount === 0) ? "과탐" : (socCount > 0 && sciCount === 0) ? "사탐" : "사과탐";

    // 최고/최저 제외 절사평균 함수
    const calcAdvancedAvg = (scoresArray) => {
        const validScores = scoresArray.filter(s => s > 0);
        const count = validScores.length;
        if (count === 0) return 0;
        if (count >= 4) {
            validScores.sort((a, b) => a - b);
            validScores.pop();
            validScores.shift();
            const sum = validScores.reduce((a, b) => a + b, 0);
            return sum / validScores.length;
        } else {
            const sum = validScores.reduce((a, b) => a + b, 0);
            return sum / count;
        }
    };

    // 💡 툴팁을 위한 과목별 유효 응시 횟수 카운팅
    const allKorScores = (window.__currentStudentScores || []).map(s => Number(s.kor_exp_pct) || 0).filter(s => s > 0);
    const allMathScores = (window.__currentStudentScores || []).map(s => Number(s.math_exp_pct) || 0).filter(s => s > 0);
    const allT1Scores = (window.__currentStudentScores || []).map(s => Number(s.tam1_exp_pct) || 0).filter(s => s > 0);
    const allT2Scores = (window.__currentStudentScores || []).map(s => Number(s.tam2_exp_pct) || 0).filter(s => s > 0);

    const kCnt = allKorScores.length;
    const mCnt = allMathScores.length;
    const t1Cnt = allT1Scores.length;
    const t2Cnt = allT2Scores.length;

    const tooltipMsg = `국(${kCnt}회) 수(${mCnt}회) 탐1(${t1Cnt}회) 탐2(${t2Cnt}회) 누적평균<br>※ 4회 이상 응시 과목은 최고/최저 제외`;

    const avgKorPct = calcAdvancedAvg(allKorScores);
    const avgMathPct = calcAdvancedAvg(allMathScores);
    const avgT1Pct = calcAdvancedAvg(allT1Scores);
    const avgT2Pct = calcAdvancedAvg(allT2Scores);

    window.__currentSimStatus = {
        scoreMode: 'current',
        streamFilter: '전체',
        scoreDiff: 0,
        search: ""
    };

    try {
        // 💡 [속도 개선] 배치표는 10분간 기억 + 정렬 고정해서 병렬로 받기
        const cutRes = await window.__cachedFetch(window.__mockCache.cutoffs, 'all', () =>
            window.__fetchAllPages(opts => _supabase.from('univ_cutoffs').select('*', opts).order('id', { ascending: true }), 'univ_cutoffs'));
        if (cutRes.error) throw new Error("배치표 DB 로드 실패: " + cutRes.error.message);
        const cutoffs = cutRes.data || [];

        if (cutoffs.length === 0) throw new Error("DB에 배치표 데이터가 존재하지 않습니다.");

        area.innerHTML = `
            <div style="background:#fff; border-radius:12px; overflow:hidden; border:1px solid #dee2e6; box-shadow:0 6px 12px rgba(0,0,0,0.04); margin-top:20px;">
                <div style="background:#fff; border-bottom:2px solid #dee2e6; display:flex; justify-content:space-between; padding:18px 25px; align-items:center; flex-wrap:wrap; gap:10px;">
                    <div style="color:#2c3e50; font-weight:900; font-size:17px; display:flex; align-items:center; gap:8px;">
                        🎯 정시 지원 시뮬레이션 <span style="font-size:12px; color:#7f8c8d; font-weight:normal;">(가산점 완벽 변환 및 터치 툴팁 적용)</span>
                    </div>
                    <div style="background:#e8f4f8; border:1px solid #3498db; color:#2980b9; padding:6px 15px; font-weight:bold; font-size:13px; border-radius:6px;">
                        실제 응시: <span style="color:#e74c3c; margin-left:4px;">${mathType}+${tamType}</span>
                    </div>
                </div>

                <div style="display:flex; align-items:center; gap:15px; padding:15px 25px; background:#fbfbfc; border-bottom:1px solid #dee2e6; flex-wrap:wrap;">
                    <div style="color:#2c3e50; font-weight:bold; font-size:14px; margin-right:5px;">🛠️ 시뮬레이션 조정</div>

                    <div style="display:flex; gap:4px; background:#ecf0f1; padding:4px; border-radius:8px;">
                        <button id="sim-btn-current" onclick="window.__setSimScoreMode('current')" style="padding:5px 12px; border-radius:6px; border:none; font-size:12px; font-weight:bold; cursor:pointer; transition:0.2s; background:#3498db; color:#fff; box-shadow:0 2px 4px rgba(0,0,0,0.1);">해당 모평</button>

                        <div style="position:relative; display:inline-block;"
                             onmouseenter="this.querySelector('.tt').style.opacity=1; this.querySelector('.tt').style.visibility='visible';"
                             onmouseleave="this.querySelector('.tt').style.opacity=0; this.querySelector('.tt').style.visibility='hidden';"
                             ontouchstart="this.querySelector('.tt').style.opacity=1; this.querySelector('.tt').style.visibility='visible';">
                            <button id="sim-btn-avg" onclick="window.__setSimScoreMode('avg')" style="padding:5px 12px; border-radius:6px; border:none; font-size:12px; font-weight:bold; cursor:help; transition:0.2s; background:transparent; color:#7f8c8d; text-decoration: underline dotted #bdc3c7; text-underline-offset: 3px;">누적 평균</button>
                            <div class="tt" style="visibility:hidden; opacity:0; position:absolute; bottom:120%; left:50%; transform:translateX(-50%); background:rgba(44, 62, 80, 0.95); color:#fff; padding:8px 12px; border-radius:6px; font-size:11px; white-space:nowrap; z-index:100; transition:0.2s; pointer-events:none; box-shadow:0 4px 6px rgba(0,0,0,0.1); line-height:1.5; text-align:center;">
                                ${tooltipMsg}
                            </div>
                        </div>
                    </div>

                    <select onchange="window.__setSimStream(this.value)" style="padding:6px 10px; border-radius:6px; border:1px solid #bdc3c7; color:#2c3e50; font-size:13px; font-weight:bold; outline:none; background:#fff; cursor:pointer;">
                        <option value="전체">전체 계열</option>
                        <option value="인문">인문 계열</option>
                        <option value="자연">자연 계열</option>
                        <option value="공통">공통 계열</option>
                        <option value="예체능">예체능</option>
                    </select>

                    <div style="display:flex; align-items:center; gap:6px;">
                        <span style="color:#7f8c8d; font-size:13px; font-weight:bold;">상향(+점):</span>
                        <input type="number" value="${window.__currentSimStatus.scoreDiff}" step="1" min="0" onchange="window.__setSimOffset(this.value)" style="width:45px; background:#fff; border:1px solid #e74c3c; color:#e74c3c; font-size:14px; font-weight:bold; text-align:center; outline:none; padding:4px; border-radius:6px;">
                    </div>

                    <div style="display:flex; align-items:center; gap:6px;">
                        <span style="color:#7f8c8d; font-size:13px; font-weight:bold;">🎯 검색:</span>
                        <input type="text" placeholder="대학/학과 검색" oninput="window.__setSimSearch(this.value)" style="width:140px; background:#fff; border:1px solid #bdc3c7; color:#3498db; font-size:13px; outline:none; padding:6px 10px; border-radius:6px; font-weight:bold;">
                    </div>

                    <div style="margin-left:auto; color:#2c3e50; font-size:13px; font-weight:bold; background:#fff; border:1px solid #ecf0f1; padding:8px 15px; border-radius:8px; box-shadow:0 2px 4px rgba(0,0,0,0.02);">
                        국 <span id="sim-score-kor" style="color:#3498db;">0</span> <span style="color:#dfe6e9; margin:0 5px;">|</span>
                        수 <span id="sim-score-math" style="color:#e74c3c;">0</span> <span style="color:#dfe6e9; margin:0 5px;">|</span>
                        탐(최고) <span id="sim-score-best-tam" style="color:#2ecc71;">0</span> <span style="color:#dfe6e9; margin:0 5px;">|</span>
                        탐(평) <span id="sim-score-avg-tam" style="color:#f39c12;">0</span>
                    </div>
                </div>

                <div id="sim-tables-container" style="overflow-x:auto; background:#fff;"></div>
            </div>
        `;

        window.__setSimScoreMode = function(mode) { window.__currentSimStatus.scoreMode = mode; window.runUniversitySimulation(); };
        window.__setSimStream = function(val) { window.__currentSimStatus.streamFilter = val; window.runUniversitySimulation(); };
        window.__setSimOffset = function(val) { window.__currentSimStatus.scoreDiff = Math.max(0, Number(val)); window.runUniversitySimulation(); };
        window.__setSimSearch = function(val) { window.__currentSimStatus.search = val; window.runUniversitySimulation(); };

        const getMatches = (isStrict, aKor, aMath, aBestTam, aAvgTam) => {
            const st = window.__currentSimStatus;
            const matches = { '가': {}, '나': {}, '다': {}, '군외': {} };
            const univSet = new Set();

            const keyword = isStrict ? "" : st.search.trim();

            cutoffs.forEach(c => {
                const cutScore = Number(c.cut_total) || 0;
                if (!cutScore) return;

                if (st.streamFilter !== '전체') {
                    const typeStr = String(c.type || "");
                    if (!typeStr.includes(st.streamFilter)) return;
                }

                const reqTamCount = Number(c.tam_cnt_1) || 2;
                const myScoreForThisUniv = Math.round(aKor + aMath + (reqTamCount === 1 ? aBestTam : aAvgTam));

                if (keyword) {
                    if (!String(c.univ_name).includes(keyword) && !String(c.dept_name).includes(keyword)) return;
                } else {
                    if (isStrict) {
                        // 현재 ±1 오차 유지 (수정 없음)
                        if (cutScore < myScoreForThisUniv - 1 || cutScore > myScoreForThisUniv + 1) return;
                    } else {
                        const targetScore = myScoreForThisUniv + st.scoreDiff;
                        const minCut = myScoreForThisUniv + 2;
                        const maxCut = targetScore + 1;
                        if (cutScore < minCut || cutScore > maxCut) return;
                    }
                }

                const combo = String(c.reflect_combo || "");
                if (mathType === "확통" && (combo.includes("미/기") || combo === "미기")) return;
                if (mathType === "미기" && (combo.includes("[확]") || combo === "확통")) return;

                const tamReq = String(c.tam_reflect || "");
                if (tamType === "사탐" && (tamReq === "과" || tamReq === "과탐")) return;
                if (tamType === "과탐" && (tamReq === "사" || tamReq === "사탐")) return;

                const badges = [];
                if (reqTamCount === 1) badges.push(tamReq === "과" || tamReq === "과탐" ? "[과1]" : tamReq === "사" || tamReq === "사탐" ? "[사1]" : "[탐1]");

                if (c.note) {
                    let nStr = String(c.note).replace(/0\.\d+/g, m => Math.round(Number(m) * 100) + "%").replace(/%%/g, "%");
                    badges.push(...nStr.split(" "));
                }

                const formatBonus = (val) => {
                    let num = Number(val);
                    if (isNaN(num) || num <= 0) return "";
                    return num < 1 ? Math.round(num * 100) : Math.round(num);
                };

                let fMi = formatBonus(c.rate_math_mi);
                let fGi = formatBonus(c.rate_math_gi);
                let fGwa = formatBonus(c.rate_tam_gwa);
                let fSa = formatBonus(c.rate_tam_sa);

                if (fMi && fMi === fGi) badges.push(`[미기+${fMi}%]`);
                else {
                    if (fMi) badges.push(`[미적+${fMi}%]`);
                    if (fGi) badges.push(`[기하+${fGi}%]`);
                }
                if (fGwa && fGwa === fSa) badges.push(`[사과+${fGwa}%]`);
                else {
                    if (fGwa) badges.push(`[과탐+${fGwa}%]`);
                    if (fSa) badges.push(`[사탐+${fSa}%]`);
                }

                // 💡 유불리 배지 로직 삭제 완료 💡

                const gun = String(c.gun || "가").trim();
                const univ = String(c.univ_name).trim();
                if (!matches[gun]) matches[gun] = {};
                if (!matches[gun][univ]) matches[gun][univ] = [];

                matches[gun][univ].push({
                    dept: c.dept_name, type: c.type, cut: cutScore,
                    diff: Math.round((myScoreForThisUniv - cutScore) * 10) / 10,
                    badges: badges, region: c.region
                });
                univSet.add(univ);
            });

            Object.keys(matches).forEach(g => {
                Object.keys(matches[g]).forEach(u => { matches[g][u].sort((a,b) => b.cut - a.cut); });
            });

            const univRankOrder = [
                "서울대", "연세대", "고려대", "서강대", "성균관대", "한양대",
                "이화여대", "중앙대", "경희대", "한국외대", "서울시립대",
                "건국대", "동국대", "홍익대", "숙명여대", "국민대", "숭실대", "세종대", "단국대",
                "인하대", "아주대", "한양대(ERICA)", "항공대", "가천대", "광운대", "명지대", "상명대",
                "가톨릭대", "한국외대(글로벌)", "서울과기대", "성신여대", "동덕여대", "덕성여대", "서울여대",
                "삼육대", "한성대", "서경대", "한국교원대", "경기대", "인천대"
            ];

            const getUnivRank = (uName) => {
                let safeIdx = -1;
                if (uName.includes("ERICA") || uName.includes("에리카")) safeIdx = univRankOrder.indexOf("한양대(ERICA)");
                else if (uName.includes("외대") && uName.includes("글로벌")) safeIdx = univRankOrder.indexOf("한국외대(글로벌)");
                else if (uName.includes("항공")) safeIdx = univRankOrder.indexOf("항공대");
                else safeIdx = univRankOrder.findIndex(u => uName.startsWith(u) || uName === u);

                return safeIdx !== -1 ? safeIdx : 999;
            };

            const getCategoryRank = (univ, dept, regionStr) => {
                if (/(의예|의학|의과)/.test(dept) && !/(식물|의공|의생명|의료|의과학|스포츠|수의|치의|한의|창의)/.test(dept)) return 10;
                if (/(치의예|치의학)/.test(dept)) return 11;
                if (/(한의예|한의학)/.test(dept)) return 12;
                if (/(수의예|수의과)/.test(dept)) return 13;
                if (/(약학|약대)/.test(dept) && !/(신약|제약|약과학|한약)/.test(dept)) return 14;

                if (/(미래|세종|천안|글로컬|WISE|와이즈|다빈치|에리카|ERICA|바이오|글로벌|메디컬)/i.test(univ)) return 35;

                const isRanked = univRankOrder.some(u => univ.startsWith(u) || univ === u);
                if (isRanked) return 20;

                const region = String(regionStr || "");
                if (region.includes("서울")) return 21;
                if (region.includes("경기") || region.includes("인천")) return 30;
                if (/(부산대|경북대|전남대|충남대|전북대|충북대|강원대|경상국립대|제주대)/.test(univ)) return 40;

                return 50;
            };

            const sortedUnivs = Array.from(univSet).sort((a, b) => {
                let deptA = "", deptB = "", regA = "", regB = "";
                ['가','나','다','군외'].forEach(g => {
                    if(matches[g][a] && matches[g][a][0]) { deptA = matches[g][a][0].dept; regA = matches[g][a][0].region; }
                    if(matches[g][b] && matches[g][b][0]) { deptB = matches[g][b][0].dept; regB = matches[g][b][0].region; }
                });

                const baseA = a.replace(/\(.*?\)/g, '').trim();
                const baseB = b.replace(/\(.*?\)/g, '').trim();

                if (baseA === baseB && baseA.length > 0) {
                    // 💡 [완벽 수정] '서울'이나 '괄호 없음'을 찾는 대신, '분교 키워드'가 없으면 무조건 본교(안암 등)로 인정!
                    const isBranchA = /(에리카|ERICA|와이즈|WISE|바이오|글로벌|글로컬|미래|세종|천안|다빈치|메디컬|국제)/i.test(a);
                    const isBranchB = /(에리카|ERICA|와이즈|WISE|바이오|글로벌|글로컬|미래|세종|천안|다빈치|메디컬|국제)/i.test(b);

                    // 본교(분교 키워드 없음)를 무조건 상단으로 올립니다.
                    if (!isBranchA && isBranchB) return -1;
                    if (isBranchA && !isBranchB) return 1;

                    // 둘 다 본교거나 둘 다 분교일 때만 가나다순 정렬
                    return a.localeCompare(b);
                }

                const catA = getCategoryRank(a, deptA, regA);
                const catB = getCategoryRank(b, deptB, regB);
                if (catA !== catB) return catA - catB;

                const rankA = getUnivRank(a);
                const rankB = getUnivRank(b);
                if (rankA !== rankB) return rankA - rankB;

                if (a.includes(b) && a.length > b.length) return 1;
                if (b.includes(a) && b.length > a.length) return -1;

                return a.localeCompare(b);
            });

            return { matches, sortedUnivs };
        };

        window.runUniversitySimulation = function() {
            const st = window.__currentSimStatus;

            const aKor = st.scoreMode === 'avg' ? avgKorPct : korPct;
            const aMath = st.scoreMode === 'avg' ? avgMathPct : mathPct;
            const aT1 = st.scoreMode === 'avg' ? avgT1Pct : t1;
            const aT2 = st.scoreMode === 'avg' ? avgT2Pct : t2;

            const aBestTam = Math.max(aT1, aT2);
            const aTamCnt = (aT1 > 0 ? 1 : 0) + (aT2 > 0 ? 1 : 0);
            const aAvgTam = aTamCnt > 0 ? (aT1 + aT2) / aTamCnt : 0;
            const sumScore = Math.round(aKor + aMath + aAvgTam);

            const scoreTitle = st.scoreMode === 'avg' ? '누적<br>평균' : '내<br>점<br>수';

            const korEl = document.getElementById('sim-score-kor');
            if (korEl) {
                korEl.innerText = Math.round(aKor * 10) / 10;
                document.getElementById('sim-score-math').innerText = Math.round(aMath * 10) / 10;
                document.getElementById('sim-score-best-tam').innerText = Math.round(aBestTam * 10) / 10;
                document.getElementById('sim-score-avg-tam').innerText = Math.round(aAvgTam * 10) / 10;

                const btnCur = document.getElementById('sim-btn-current');
                const btnAvg = document.getElementById('sim-btn-avg');
                if(st.scoreMode === 'current') {
                    btnCur.style.background = '#3498db'; btnCur.style.color = '#fff'; btnCur.style.boxShadow = '0 2px 4px rgba(0,0,0,0.1)';
                    btnAvg.style.background = 'transparent'; btnAvg.style.color = '#7f8c8d'; btnAvg.style.boxShadow = 'none';
                    btnAvg.style.textDecoration = 'underline dotted #bdc3c7';
                } else {
                    btnAvg.style.background = '#3498db'; btnAvg.style.color = '#fff'; btnAvg.style.boxShadow = '0 2px 4px rgba(0,0,0,0.1)';
                    btnCur.style.background = 'transparent'; btnCur.style.color = '#7f8c8d'; btnCur.style.boxShadow = 'none';
                    btnAvg.style.textDecoration = 'none';
                }
            }

            const leftData = getMatches(true, aKor, aMath, aBestTam, aAvgTam);
            const shouldShowRight = st.scoreDiff > 0 || st.search.trim() !== "";
            const rightData = shouldShowRight ? getMatches(false, aKor, aMath, aBestTam, aAvgTam) : { matches: {}, sortedUnivs: [] };

            const ALL_GROUPS = ['가', '나', '다', '군외'];

            const renderCards = (univData, isSearchResult = false) => {
                if(!univData || univData.length === 0) return '';
                const keyword = st.search.trim();
                const regex = keyword ? new RegExp(`(${keyword})`, 'gi') : null;

                const limit = isSearchResult ? 999 : 6;
                const slicedData = univData.slice(0, limit);

                let htmlStr = slicedData.map(d => {
                    const diffColor = d.diff > 0 ? '#2ecc71' : (d.diff < 0 ? '#e74c3c' : '#f39c12');
                    const diffStr = d.diff > 0 ? `+${d.diff}` : (d.diff === 0 ? '±0' : d.diff);

                    let badgeHtml = "";
                    d.badges.forEach(b => {
                        let badgeText = String(b).replace(/0\.\d+/g, match => Math.round(Number(match) * 100) + "%").replace(/%%/g, "%");

                        let bg = "#f1f2f6"; let color = "#7f8c8d"; let bo = "1px solid #dfe6e9";
                        if(badgeText.includes("🟢")) { bg = "#e8f8f5"; color = "#27ae60"; bo = "1px solid #2ecc71"; }
                        else if(badgeText.includes("🔴")) { bg = "#fdedec"; color = "#c0392b"; bo = "1px solid #e74c3c"; }
                        else if(badgeText.includes("미적") || badgeText.includes("기하") || badgeText.includes("미기")) { bg = "#fdf3f2"; color = "#e74c3c"; bo="1px solid #fadbd8"; }
                        else if(badgeText.includes("과탐") || badgeText.includes("과1") || badgeText.includes("사1") || badgeText.includes("탐1")) { bg = "#eaf2f8"; color = "#2980b9"; bo="1px solid #d4e6f1"; }
                        badgeHtml += `<span style="background:${bg}; border:${bo}; color:${color}; padding:2px 6px; border-radius:4px; font-size:10px; font-weight:bold; display:inline-block; margin:2px 1px;">${badgeText}</span>`;
                    });

                    let dispDept = d.dept;
                    if (isSearchResult && regex) dispDept = dispDept.replace(regex, `<span style="background:#f1c40f; color:#000; padding:0 2px; border-radius:2px;">$1</span>`);

                    return `
                        <div style="background:#fff; border:1px solid #ecf0f1; border-radius:8px; padding:10px; margin-bottom:6px; text-align:center; box-shadow:0 2px 4px rgba(0,0,0,0.02); transition:0.2s;">
                            <div style="font-size:11px; color:#95a5a6; margin-bottom:2px;">[${d.type}]</div>
                            <div style="font-size:13px; color:#2c3e50; font-weight:bold; margin-bottom:6px; word-break:keep-all; line-height:1.3;">${dispDept}</div>
                            <div style="font-size:15px; color:${diffColor}; font-weight:900;">${d.cut} <span style="font-size:11px; color:#7f8c8d; font-weight:normal;">(${diffStr})</span></div>
                            ${badgeHtml ? `<div style="margin-top:6px;">${badgeHtml}</div>` : ''}
                        </div>
                    `;
                }).join('');

                if (isSearchResult && univData.length > 6) {
                    return `<div class="dept-scroll" style="max-height: 480px; overflow-y: auto; overflow-x: hidden; padding-right: 4px; margin-right: -4px;">
                              <style>
                                .dept-scroll::-webkit-scrollbar { width: 6px; }
                                .dept-scroll::-webkit-scrollbar-thumb { background: #bdc3c7; border-radius: 4px; }
                              </style>
                              ${htmlStr}
                            </div>`;
                }

                if (!isSearchResult && univData.length > limit) {
                    htmlStr += `<div style="font-size:11px; color:#95a5a6; padding:6px 0 2px 0; font-weight:bold;">...외 ${univData.length - limit}개 학과 숨김</div>`;
                }
                return htmlStr;
            };

            const renderTableCols = (univs, matchDict, gun, isSearchResult) => {
                let html = '';
                const keyword = st.search.trim();
                const regex = keyword ? new RegExp(`(${keyword})`, 'gi') : null;

                univs.forEach(u => {
                    let dispU = u;
                    if (isSearchResult && regex) dispU = dispU.replace(regex, `<span style="background:#f1c40f; color:#000; padding:0 2px; border-radius:2px;">$1</span>`);

                    const tableHtml = `<table style="width:100%; border-collapse:collapse; height:100%;">
                                        <thead><tr><th style="background:rgba(0,0,0,0.03); color:#34495e; font-size:13px; padding:10px; border-bottom:1px solid #dee2e6; border-right:1px solid #ecf0f1; white-space:nowrap; position:sticky; top:0; z-index:2;">${dispU}</th></tr></thead>
                                        <tbody><tr><td style="vertical-align:top; padding:8px; border:1px solid #ecf0f1; min-width:130px; background:#fdfdfd;">${renderCards(matchDict[gun][u], isSearchResult)}</td></tr></tbody>
                                       </table>`;
                    html += `<td style="padding:0; border:none; vertical-align:top;">${tableHtml}</td>`;
                });
                return html;
            };

            let rowsHtml = '';
            ALL_GROUPS.forEach((gun, idx) => {
                const isFirst = (idx === 0);

                const limitLeft = 6;
                const limitRight = st.search.trim() ? 20 : 6;

                const gunLeftUnivs = leftData.sortedUnivs.filter(u => leftData.matches[gun][u] && leftData.matches[gun][u].length > 0).slice(0, limitLeft);
                const gunRightUnivs = rightData.sortedUnivs.filter(u => rightData.matches[gun][u] && rightData.matches[gun][u].length > 0).slice(0, limitRight);

                let hasLeft = gunLeftUnivs.length > 0;
                let hasRight = shouldShowRight && gunRightUnivs.length > 0;

                if (hasLeft || hasRight) {

                    let leftTableHtml = hasLeft ?
                        `<table style="width:100%; border-collapse:collapse; height:100%;">
                            <tbody><tr>${renderTableCols(gunLeftUnivs, leftData.matches, gun, false)}</tr></tbody>
                         </table>` : `<div style="padding:20px; color:#bdc3c7; text-align:center; font-size:12px; font-weight:bold;">조건에 맞는 대학 없음</div>`;

                    let rightTableHtml = hasRight ?
                        `<table style="width:100%; border-collapse:collapse; height:100%;">
                            <tbody><tr>${renderTableCols(gunRightUnivs, rightData.matches, gun, true)}</tr></tbody>
                         </table>` : `<div style="padding:20px; color:#f5b041; text-align:center; font-size:12px; font-weight:bold;">조건에 맞는 검색/상향 대학 없음</div>`;

                    rowsHtml += `<tr style="border-bottom:1px solid #dee2e6;">`;

                    if (isFirst) rowsHtml += `<td rowspan="4" style="width:50px; background:#e8f4f8; color:#2980b9; text-align:center; font-weight:900; font-size:14px; border-right:1px solid #dee2e6; border-bottom:1px solid #dee2e6;">${scoreTitle}<br><br><span style="font-size:18px; color:#e74c3c;">${sumScore}</span></td>`;
                    rowsHtml += `<td style="width:35px; text-align:center; font-weight:bold; font-size:14px; background:#f8f9fa; color:#2c3e50; border-right:1px solid #dee2e6; border-bottom:1px solid #dee2e6;">${gun}</td>`;
                    rowsHtml += `<td style="padding:0; vertical-align:top; border-right:1px solid #dee2e6; background:#fff;">${leftTableHtml}</td>`;

                    if (shouldShowRight) {
                        const rightTitle = st.search.trim() ? "검색<br>결과" : "상향<br>지원";
                        if (isFirst) rowsHtml += `<td rowspan="4" style="width:45px; text-align:center; color:#e74c3c; font-size:18px; font-weight:bold; border-right:1px solid #dee2e6; background:#fdf3f2; border-bottom:1px solid #dee2e6;">▶<br><span style="font-size:11px; color:#e74c3c; display:block; margin-top:8px;">${rightTitle}</span></td>`;
                        rowsHtml += `<td style="width:35px; text-align:center; font-weight:bold; font-size:14px; background:#f8f9fa; color:#2c3e50; border-right:1px solid #dee2e6; border-bottom:1px solid #dee2e6;">${gun}</td>`;
                        rowsHtml += `<td style="padding:0; vertical-align:top; background:#fff;">${rightTableHtml}</td>`;
                    }
                    rowsHtml += `</tr>`;
                }
            });

            const tableContainer = document.getElementById('sim-tables-container');
            if (tableContainer) {
                tableContainer.innerHTML = `<table style="width:100%; border-collapse:collapse; min-width:900px; height:100%;"><tbody>${rowsHtml}</tbody></table>`;
            }
        };

        window.runUniversitySimulation();

    } catch (err) {
        area.innerHTML = `<div style="text-align:center; padding:30px; background:#fdedec; border:1px solid #fadbd8; color:#c0392b; border-radius:8px; margin-top:20px;"><b>오류가 발생했습니다:</b><br>${err.message}</div>`;
    }
};

// =========================================================
// 💡 [버그 수정 & 업그레이드] 드롭다운 시험 변경 마스터 컨트롤러
// =========================================================
window.__changeSummaryExam = function(examLabel) {
    window.__compareExam = null; // 💡 기준 시험이 바뀌면 비교 시험도 기본값으로
    // 1. 전역 상태(현재 선택된 시험명) 업데이트
    window.__currentSummaryExam = examLabel;

    // 2. 첫 번째 구역: [성적 요약 테이블] 즉시 변경
    if (typeof window.__renderGradeSummaryTable === 'function') {
        window.__renderGradeSummaryTable();
    }

    // 3. 두 번째 & 세 번째 구역: [취약 영역 레이더 차트] & [정오표 상세 분석] 업데이트
    // 사용자가 멈춘 것으로 오해하지 않도록 로딩 UI 즉시 표출
    const vulnArea = document.getElementById('vulnerability-area');
    if (vulnArea) {
        vulnArea.innerHTML = '<div style="text-align:center; padding:40px; color:#3498db; font-weight:bold;">⏳ 새로운 시험의 취약 영역을 분석 중입니다...</div>';
    }
    const errataArea = document.getElementById('grade-errata-area');
    if (errataArea) {
        errataArea.innerHTML = '<div style="text-align:center; padding:40px; color:#3498db; font-weight:bold;">⏳ 해당 시험의 정오표 데이터를 불러오는 중입니다...</div>';
    }

    // 수퍼베이스에서 바뀐 시험의 정오표/취약영역 데이터를 다시 끌어오기
    if (typeof window.__loadGradeErrata === 'function') {
        window.__loadGradeErrata(examLabel);
    }

    // 4. 정시 시뮬레이션 보드 자동 동기화
    const simArea = document.getElementById('univ-simulation-area');
    if (simArea && simArea.style.display === 'block') {
        simArea.style.display = 'none'; // 잠깐 숨겼다가
        window.__openUnivSimulation();  // 새로운 점수로 시뮬레이터 즉시 재가동!
    }

    // 💡 5. [핵심 추가] 상단 요약 시험을 변경하면, 추이 그래프 쪽의 "히든 등수 메뉴"도 즉시 동기화되도록 UI 새로고침!
    if (typeof window.__renderGradeTrendUI === 'function') {
        window.__renderGradeTrendUI();
    }
};

// =========================================================
// 💡 [데이터 연동 수정] 성적 요약 테이블 (한국사 extra_raw 반영)
// =========================================================
window.__renderGradeSummaryTable = function() {
    const area = document.getElementById('grade-summary-table-area');
    const score = window.__currentStudentScores.find(s => s.exam_label === window.__currentSummaryExam) || {};

    // 💡 [도우미 1] 줄임말 과목명을 표준 명칭으로 변경
    const stdName = (n) => {
        if (!n || n === '-' || n === 'null') return '-';
        let s = String(n).trim();
        const map = {
            '언매': '언어와 매체', '화작': '화법과 작문',
            '확통': '확률과 통계', '미적': '미적분',
            '생윤': '생활과 윤리', '윤사': '윤리와 사상',
            '한지': '한국 지리', '세지': '세계 지리',
            '동사': '동아시아사', '정법': '정치와 법',
            '사문': '사회 문화', '물1': '물리학1',
            '화1': '화학1', '생1': '생명과학1', '지1': '지구과학1',
            '지학1': '지구과학1', '생물1': '생명과학1'
        };
        return window.__esc(map[s] || s);
    };

    // 💡 [도우미 2] 값이 0이거나 없을 때 하이픈(-) 처리
    const v = (val) => {
        if (val === null || val === undefined || val === "" || val === 0 || val === "0") return '-';
        return window.__esc(val);
    };

    area.innerHTML = `
        <div style="overflow-x:auto; border-radius:8px; border:1px solid #dee2e6;">
            <style>
                .sum-table { width:100%; border-collapse:collapse; font-size:13px; text-align:center; color:#2c3e50; min-width:750px; background:#fff; }
                .sum-table th, .sum-table td { border-bottom:1px solid #ecf0f1; padding:12px 10px; height: 45px; }
                .sum-table th { color:#7f8c8d; background:#fbfbfc; border-bottom:2px solid #dee2e6; font-weight:bold; }
                .sum-table td.header-col { font-weight:bold; color:#7f8c8d; background:#fbfbfc; border-right:1px solid #ecf0f1; width:110px; text-align:left; padding-left:20px; }
                .sum-table td { font-weight:bold; font-size: 14px; }
                .sum-kor { color:#3498db; } .sum-math { color:#e74c3c; } .sum-tam1 { color:#27ae60; } .sum-tam2 { color:#f39c12; }
                .sum-eng { color:#9b59b6; }
            </style>
            <table class="sum-table">
                <thead>
                    <tr><th>과목</th><th>국어</th><th>수학</th><th>영어</th><th>한국사</th><th>탐구1</th><th>탐구2</th></tr>
                </thead>
                <tbody>
                    <tr>
                        <td class="header-col">선택과목</td>
                        <td class="sum-kor">${stdName(score.kor_choice)}</td>
                        <td class="sum-math">${stdName(score.math_choice)}</td>
                        <td>-</td>
                        <td>-</td>
                        <td class="sum-tam1">${stdName(score.tam1_name)}</td>
                        <td class="sum-tam2">${stdName(score.tam2_name)}</td>
                    </tr>
                    <tr>
                        <td class="header-col">원점수</td>
                        <td>${v(score.kor_raw_total)}</td>
                        <td>${v(score.math_raw_total)}</td>
                        <td>${v(score.eng_raw)}</td>
                        <td>${v(score.extra_raw)}</td>
                        <td>${v(score.tam1_raw)}</td>
                        <td>${v(score.tam2_raw)}</td>
                    </tr>
                    <tr>
                        <td class="header-col">표준점수</td>
                        <td>${v(score.kor_exp_std)}</td>
                        <td>${v(score.math_exp_std)}</td>
                        <td>-</td>
                        <td>-</td>
                        <td>${v(score.tam1_exp_std)}</td>
                        <td>${v(score.tam2_exp_std)}</td>
                    </tr>
                    <tr>
                        <td class="header-col">백분위</td>
                        <td class="sum-kor">${v(score.kor_exp_pct)}</td>
                        <td class="sum-math">${v(score.math_exp_pct)}</td>
                        <td>-</td>
                        <td>-</td>
                        <td class="sum-tam1">${v(score.tam1_exp_pct)}</td>
                        <td class="sum-tam2">${v(score.tam2_exp_pct)}</td>
                    </tr>
                    <tr>
                        <td class="header-col">등급</td>
                        <td>${v(score.kor_exp_grade)}</td>
                        <td>${v(score.math_exp_grade)}</td>
                        <td class="sum-eng">${v(score.eng_grade)}</td>
                        <td>${v(score.extra_grade)}</td>
                        <td>${v(score.tam1_exp_grade)}</td>
                        <td>${v(score.tam2_exp_grade)}</td>
                    </tr>
                    ${window.__deltaRowHtml(score)}
                </tbody>
            </table>
        </div>
    `;
};

// =========================================================
// 💡 [과탐 오류 해결] 로마자(I, II) 자동 변환 및 과탐/사탐 그룹 매칭 강화
// =========================================================
window.__loadGradeErrata = async function(examLabel) {
    const container = document.getElementById('grade-errata-area');
    const vulnArea = document.getElementById('vulnerability-area');
    if (!container) return;

    container.innerHTML = '<div style="text-align:center; padding:30px; color:#95a5a6;"><span style="font-size:24px; display:block; margin-bottom:10px;">⏳</span>상세 데이터를 모아 분석하는 중입니다...</div>';

    const studentScoresMap = {};
    window.__currentStudentScores.forEach(s => studentScoresMap[s.exam_label] = s);
    const scoreInfo = studentScoresMap[examLabel];

    if (!scoreInfo) {
        container.innerHTML = '<div style="text-align:center; padding:20px; color:#7f8c8d;">데이터가 없습니다.</div>';
        if (vulnArea) vulnArea.innerHTML = '<div style="text-align:center; padding:20px; color:#7f8c8d;">데이터가 없습니다.</div>';
        return;
    }

    const studentId = String(scoreInfo.student_id || "").trim();
    // 💡 [버그 수정] 학생/시험을 빠르게 바꿀 때 늦게 도착한 결과가 덮어쓰지 않도록
    const mySeq = window.__detailSeq;
    const myErrataSeq = ++window.__errataSeq;
    const isStale = () => mySeq !== window.__detailSeq || myErrataSeq !== window.__errataSeq;
    // 💡 [속도] 답안 분포 · 내 답 · 정답은 정오표를 받는 동안 같이 받기 시작 (기다리지 않음)
    const ansEarly = window.__ansPrepare(examLabel, studentId, [scoreInfo.kor_choice, scoreInfo.math_choice, '영어', scoreInfo.tam1_name, scoreInfo.tam2_name]);
    const targetExams = window.__isCumulativeRadar ? window.__currentStudentScores.map(s => s.exam_label) : [examLabel];

    try {
        // 💡 [버그 수정] 단원표가 1,000줄을 넘어도 잘리지 않게 나눠 받기 (id 칸이 없으면 예전 방식)
        const unitRes = await window.__cachedFetch(window.__mockCache.unitMap, 'all', async () => {
            const r = await window.__fetchAllPages(opts => _supabase.from('unit_map').select('*', opts).order('id', { ascending: true }), 'unit_map');
            if (!r.error) return r;
            return _supabase.from('unit_map').select('*').then(x => x);
        });
        if (isStale()) return;
        window.__unitMap = unitRes.data || [];

        let allMyErrata = [];
        let allQInfos = [];
        let currentExamAllErrata = [];
        let currentExamStatsRows = null;

        // window.__loadGradeErrata 내부의 fetchExamData 함수만 이 코드로 교체하세요
const fetchExamData = async (ex) => {
    // 💡 [속도 개선] 전체 정오표 대신
    //   - 문항별 정답 인원/응시 인원은 DB 함수(mock_errata_stats)로 계산해서 받고
    //   - 학생 본인 정오표만 따로 받음
    //   DB 함수가 없거나 실패하면 예전처럼 전체 정오표를 받아 계산 (화면 결과는 동일)
    const needStats = (ex === examLabel);
    const [mineRes, qRes, statsRes] = await Promise.all([
        window.__getMyErrata(ex, studentId),
        window.__getQInfo(ex),
        needStats ? window.__getExamStats(ex) : Promise.resolve(null)
    ]);
    const qInfos = (qRes && qRes.data) || [];
    let studentExErrata = (mineRes && !mineRes.error && mineRes.data) || [];
    let statsRows = null, allExErrata = null;

    const statsOk = statsRes && !statsRes.error && Array.isArray(statsRes.data);
    if (statsOk) { statsRows = statsRes.data; window.__statsRpcOk = true; }

    if ((needStats && !statsOk) || (mineRes && mineRes.error)) {
        const errRes = await window.__getAllErrata(ex);
        allExErrata = errRes.data || [];
        studentExErrata = allExErrata.filter(e => String(e.student_id || "").trim() === studentId || Object.values(e).some(val => String(val).trim() === studentId));
    }

    return { ex, allExErrata, statsRows, studentExErrata, qInfos };
};

        const results = await Promise.all(targetExams.map(ex => fetchExamData(ex)));
        if (isStale()) return;
        setTimeout(() => window.__prefetchOtherExams(studentId, examLabel, mySeq), 300); // 💡 다른 시험 미리 받기
        results.forEach(res => {
            if (res.ex === examLabel) { currentExamAllErrata = res.allExErrata || []; currentExamStatsRows = res.statsRows; }
            allMyErrata = allMyErrata.concat(res.studentExErrata);
            allQInfos = allQInfos.concat(res.qInfos);
        });

        if ((currentExamStatsRows ? currentExamStatsRows.length : currentExamAllErrata.length) === 0) {
            const box = window.__gradeErrorBox('이 시험의 정오표 자료를 가져오지 못했습니다.');
            container.innerHTML = box;
            if (vulnArea) vulnArea.innerHTML = box; // 💡 취약 영역도 "분석 중"에서 멈추지 않게
            return;
        }

        const myCurrentErrata = allMyErrata.filter(e => e.exam_label === examLabel);
        window.__lastMyErrata = { exam: examLabel, rows: myCurrentErrata }; // 💡 상담용 성적표에서 씀
        if (myCurrentErrata.length === 0) {
            const msg = '<div style="text-align:center; padding:30px; color:#95a5a6; border:1px solid #f1f2f6; border-radius:8px;">이 시험의 정오표 데이터가 아직 등록되지 않았습니다.</div>';
            container.innerHTML = msg;
            if (vulnArea) vulnArea.innerHTML = msg;
            return;
        }

        const normalizeSubj = (name) => {
            return window.__subjKey(name); // 💡 전역 과목 이름 규칙 사용 (아래는 예전 규칙, 쓰지 않음)
            let s = String(name || "").trim().replace(/\s+/g, '').replace(/·/g, '');
            s = s.replace(/II/g, '2').replace(/I/g, '1').replace(/Ⅱ/g, '2').replace(/Ⅰ/g, '1');
            if (s.includes('화법') || s.includes('화작')) return '화법과작문';
            if (s.includes('언어') || s.includes('언매')) return '언어와매체';
            if (s.includes('미적')) return '미적분';
            if (s.includes('확률') || s.includes('확통')) return '확률과통계';
            if (s.includes('기하')) return '기하';
            if (s.includes('생활') || s.includes('생윤')) return '생활과윤리';
            if ((s.includes('윤리') && s.includes('사상')) || s.includes('윤사')) return '윤리와사상';
            if (s.includes('한국지리') || s.includes('한지')) return '한국지리';
            if (s.includes('세계지리') || s.includes('세지')) return '세계지리';
            if (s.includes('동아시아') || s.includes('동사')) return '동아시아사';
            if (s.includes('세계사')) return '세계사';
            if (s.includes('정치') || s.includes('정법')) return '정치와법';
            if (s.includes('경제')) return '경제';
            if ((s.includes('사회') && s.includes('문화')) || s.includes('사문')) return '사회문화';
            if (s.includes('물리') && s.includes('1')) return '물리학1';
            if (s.includes('화학') && s.includes('1')) return '화학1';
            if ((s.includes('생명') || s.includes('생물')) && s.includes('1')) return '생명과학1';
            if ((s.includes('지구') || s.includes('지학')) && s.includes('1')) return '지구과학1';
            if (s.includes('물리') && s.includes('2')) return '물리학2';
            if (s.includes('화학') && s.includes('2')) return '화학2';
            if ((s.includes('생명') || s.includes('생물')) && s.includes('2')) return '생명과학2';
            if ((s.includes('지구') || s.includes('지학')) && s.includes('2')) return '지구과학2';
            if (s === '수학1' || s === '수1') return '수학1';
            if (s === '수학2' || s === '수2') return '수학2';
            if (s.includes('영어')) return '영어';
            if (s.includes('국어')) return '국어';
            if (s.includes('수학')) return '수학';
            return s;
        };

        const stats = {};
        const addToStats = (targetKey, rowData) => {
            if (!stats[targetKey]) stats[targetKey] = {};
            for (let i = 1; i <= 45; i++) {
                const val = String(rowData[`q${i}`] || "").trim();
                if (['O', 'X', '○', '×', 'o', 'x'].includes(val)) {
                    if (!stats[targetKey][i]) stats[targetKey][i] = { o: 0, total: 0 };
                    stats[targetKey][i].total++;
                    if (['O', '○', 'o'].includes(val)) stats[targetKey][i].o++;
                }
            }
        };

        if (currentExamStatsRows) {
            // 💡 DB에서 계산해 온 문항별 집계를 같은 형태(stats[과목][문항] = {o, total})로 합산
            const addCount = (targetKey, r) => {
                if (!stats[targetKey]) stats[targetKey] = {};
                const qn = Number(r.q);
                if (qn > 0) {
                    if (!stats[targetKey][qn]) stats[targetKey][qn] = { o: 0, total: 0 };
                    stats[targetKey][qn].o += Number(r.o_count) || 0;
                    stats[targetKey][qn].total += Number(r.total) || 0;
                }
            };
            currentExamStatsRows.forEach(r => {
                const normSubj = normalizeSubj(r.subject);
                addCount(normSubj, r);
                if (['화법과작문', '언어와매체', '국어'].includes(normSubj)) addCount('국어공통', r);
                if (['미적분', '기하', '확률과통계', '수학', '수학1', '수학2'].includes(normSubj)) addCount('수학공통', r);
            });
        } else {
            currentExamAllErrata.forEach(row => {
                const normSubj = normalizeSubj(row.subject);
                addToStats(normSubj, row);
                if (['화법과작문', '언어와매체', '국어'].includes(normSubj)) addToStats('국어공통', row);
                if (['미적분', '기하', '확률과통계', '수학', '수학1', '수학2'].includes(normSubj)) addToStats('수학공통', row);
            });
        }

        const qInfoMap = {};
        const qInfoRawMap = {};

        allQInfos.forEach(q => {
            const exLabel = q.exam_label;
            const normSubj = normalizeSubj(q.subject);
            if (!qInfoMap[normSubj]) qInfoMap[normSubj] = {};
            if (!qInfoRawMap[exLabel]) qInfoRawMap[exLabel] = {};
            if (!qInfoRawMap[exLabel][normSubj]) qInfoRawMap[exLabel][normSubj] = {};

            const qNum = parseInt(String(q.question_num).replace(/[^0-9]/g, ''), 10);
            if (isNaN(qNum)) return;

            let rawUnit = String(q.unit_name || '').replace(/^\d+\.?\s*/, '').trim();
            const subUnitName = String(q.sub_unit || q.subunit || '').replace(/^\d+\.?\s*/, '').trim();
            let rawBeh = String(q.behavior_domain || q.eval_name || '').replace(/^\d+\.?\s*/, '').trim();

            let uKey = 9999; let bKey = 'Z';
            const cleanU = rawUnit.replace(/\s+/g, '');
            const cleanB = rawBeh.replace(/\s+/g, '');

            // 💡 [핵심 교정] 로마자 변환 및 과탐/사탐 포괄 허용 로직
            const isSubjMatch = (u) => {
                if (!u.subject) return true;
                let mSubj = String(u.subject).replace(/\s+/g, '');

                // 1. 수퍼베이스에 잘못 올라간 로마자를 1, 2로 강제 번역 (물리학I -> 물리학1)
                mSubj = mSubj.replace(/II/g, '2').replace(/I/g, '1').replace(/Ⅱ/g, '2').replace(/Ⅰ/g, '1');

                // 2. DB에 '과탐'이나 '사탐'이라고 뭉뚱그려 적은 경우도 모두 통과시켜줌
                if (['과탐', '과학탐구'].includes(mSubj) && ['물리학1', '화학1', '생명과학1', '지구과학1', '물리학2', '화학2', '생명과학2', '지구과학2'].includes(normSubj)) return true;
                if (['사탐', '사회탐구'].includes(mSubj) && ['생활과윤리', '윤리와사상', '한국지리', '세계지리', '동아시아사', '세계사', '정치와법', '경제', '사회문화'].includes(normSubj)) return true;

                const baseNorm = normSubj.replace(/[12ⅠⅡIIV]/g, '').replace(/과학/g, '').replace(/학/g, '');
                const baseMap = mSubj.replace(/[12ⅠⅡIIV]/g, '').replace(/과학/g, '').replace(/학/g, '');
                const isTamguMatch = baseNorm && baseMap && (baseNorm.includes(baseMap) || baseMap.includes(baseNorm)) && (normSubj.slice(-1) === mSubj.slice(-1));
                return mSubj === normSubj || mSubj.includes(normSubj) || normSubj.includes(mSubj) || isTamguMatch;
            };

            const getNum = (v) => { const n = parseInt(String(v).replace(/[^0-9]/g, ''), 10); return isNaN(n) ? 9999 : n; };

            if (window.__unitMap && window.__unitMap.length > 0) {
                let foundUnit = window.__unitMap.find(u => isSubjMatch(u) && String(u.unit_name || u.unit || '').replace(/\s+/g, '') === cleanU);
                if (!foundUnit) {
                    foundUnit = window.__unitMap.find(u => {
                        const mName = String(u.unit_name || u.unit || '').replace(/\s+/g, '');
                        return isSubjMatch(u) && mName && (mName.includes(cleanU) || cleanU.includes(mName));
                    });
                }
                if (foundUnit) {
                    rawUnit = foundUnit.unit_name || rawUnit;
                    uKey = getNum(foundUnit.unit_key ?? foundUnit.unit_code);
                }

                if (cleanB && cleanB !== '-') {
                    let foundBeh = window.__unitMap.find(u => {
                        const mBehName = String(u.eval_name || u.eval || '').replace(/\s+/g, '');
                        const mBehKey = String(u.eval_key || u.eval_code || '').trim();
                        return isSubjMatch(u) && ((mBehName && mBehName === cleanB) || (q.eval_key && q.eval_key === mBehKey));
                    });
                    if (!foundBeh) {
                        foundBeh = window.__unitMap.find(u => {
                            const mBehName = String(u.eval_name || u.eval || '').replace(/\s+/g, '');
                            return isSubjMatch(u) && mBehName && (mBehName.includes(cleanB) || cleanB.includes(mBehName));
                        });
                    }
                    if (foundBeh) {
                        rawBeh = foundBeh.eval_name || rawBeh;
                        bKey = String(foundBeh.eval_key || foundBeh.eval_code || 'Z');
                    }
                }
            }

            rawUnit = window.__esc(rawUnit); // 💡 [안전] 화면에 넣기 전 특수문자 처리
            rawBeh = window.__esc(rawBeh);
            qInfoRawMap[exLabel][normSubj][qNum] = { unit: rawUnit, subUnit: subUnitName, beh: rawBeh, unitKey: uKey, behKey: bKey, qSubj: normSubj };

            if (exLabel === examLabel) {
                let labelHtml = '';
                if (normSubj === '수학' || normSubj === '수학공통') {
                    const uStr = rawUnit.replace(/\s+/g, '');
                    if (uStr.includes('지수') || uStr.includes('로그') || uStr.includes('삼각') || uStr.includes('수열')) labelHtml += `<span style="color:#2980b9; font-weight:900; margin-right:6px;">[수학I]</span>`;
                    else if (uStr.includes('극한') || uStr.includes('연속') || uStr.includes('미분') || uStr.includes('적분')) labelHtml += `<span style="color:#2ecc71; font-weight:900; margin-right:6px;">[수학II]</span>`;
                    else if (uStr.includes('다항식') || uStr.includes('방정식') || uStr.includes('부등식') || uStr.includes('도형') || uStr.includes('함수') || uStr.includes('경우')) labelHtml += `<span style="color:#27ae60; font-weight:900; margin-right:6px;">[고1수학]</span>`;
                } else if (normSubj === '수학1') labelHtml += `<span style="color:#2980b9; font-weight:900; margin-right:6px;">[수학I]</span>`;
                else if (normSubj === '수학2') labelHtml += `<span style="color:#2ecc71; font-weight:900; margin-right:6px;">[수학II]</span>`;

                const isTamgu = !['국어', '국어공통', '화법과작문', '언어와매체', '수학', '수학공통', '미적분', '기하', '확률과통계', '영어', '수학1', '수학2'].includes(normSubj);
                if (isTamgu && uKey !== 9999) labelHtml += `<span style="display:inline-flex; align-items:center; justify-content:center; width:18px; height:18px; background:#8e44ad; color:#fff; border-radius:4px; font-size:11px; font-weight:bold; margin-right:8px; vertical-align:middle;">${uKey}</span>`;
                let labelArr = [];
                if (rawUnit !== '기타') labelArr.push(rawUnit);
                if (isTamgu && subUnitName && subUnitName !== '-' && subUnitName !== 'null') labelArr.push(window.__esc(subUnitName.replace(/^\d+\.?\s*/, '')));
                let joinedUnit = labelArr.join(' - ');
                if (!joinedUnit) joinedUnit = '단원 정보 없음';
                labelHtml += joinedUnit;
                if (rawBeh !== '기타') labelHtml += ` <span style="font-size:11px; color:#95a5a6; border:1px solid #ecf0f1; padding:2px 6px; border-radius:4px; margin-left:6px; background:#f8f9fa;">${rawBeh}</span>`;
                qInfoMap[normSubj][qNum] = labelHtml;
            }
        });

        const radarStats = {};

        allMyErrata.forEach(row => {
            const exLabel = row.exam_label;
            const normS = normalizeSubj(row.subject);
            const exScoreInfo = studentScoresMap[exLabel] || scoreInfo;
            const myKorChoice = normalizeSubj(exScoreInfo.kor_choice);
            const myMathChoice = normalizeSubj(exScoreInfo.math_choice);

            const getMajorCategory = (s) => {
                if (['국어', '국어공통', '화법과작문', '언어와매체'].includes(s) || s === myKorChoice) return '국어';
                if (['수학', '수학공통', '수학1', '수학2', '미적분', '기하', '확률과통계'].includes(s) || s === myMathChoice) return '수학';
                if (s === '영어') return '영어';

                const normTam1 = normalizeSubj(exScoreInfo.tam1_name);
                const normTam2 = normalizeSubj(exScoreInfo.tam2_name);

                const prettyName = (name) => {
                    const map = {
                        '생활과윤리': '생활과 윤리', '사회문화': '사회·문화', '윤리와사상': '윤리와 사상',
                        '정치와법': '정치와 법', '한국지리': '한국 지리', '세계지리': '세계 지리'
                    };
                    return map[name] || name;
                };

                if (s === normTam1) return prettyName(normTam1);
                if (s === normTam2) return prettyName(normTam2);
                return null;
            };

            const majorCat = getMajorCategory(normS);
            if (!majorCat) return;
            if (!radarStats[majorCat]) radarStats[majorCat] = { units: {}, behaviors: {} };

            for (let i = 1; i <= 45; i++) {
                const ox = String(row[`q${i}`] || "").trim();
                if (!['O','X','○','×','o','x'].includes(ox)) continue;

                const isO = ['O','○','o'].includes(ox);
                let info = null;

                if (majorCat === '국어') {
                    if (i >= 35) info = qInfoRawMap[exLabel]?.[myKorChoice]?.[i];
                    if (!info) info = qInfoRawMap[exLabel]?.['국어공통']?.[i] || qInfoRawMap[exLabel]?.['국어']?.[i] || qInfoRawMap[exLabel]?.['공통']?.[i];
                } else if (majorCat === '수학') {
                    if (i >= 23) info = qInfoRawMap[exLabel]?.[myMathChoice]?.[i];
                    if (!info) info = qInfoRawMap[exLabel]?.['수학공통']?.[i] || qInfoRawMap[exLabel]?.['수학']?.[i] || qInfoRawMap[exLabel]?.['수학1']?.[i] || qInfoRawMap[exLabel]?.['수학2']?.[i];
                } else {
                    info = qInfoRawMap[exLabel]?.[normS]?.[i];
                }

                if (!info) info = { unit: '분류없음', subUnit: '분류없음', beh: '분류없음', unitKey: 9999, behKey: 'Z', qSubj: normS };

                const u = info.unit; const b = info.beh;

                if (!radarStats[majorCat].units[u]) radarStats[majorCat].units[u] = { o: 0, total: 0, unitKey: info.unitKey, qSubj: info.qSubj, details: {} };
                radarStats[majorCat].units[u].total++;
                if (isO) radarStats[majorCat].units[u].o++;

                const isTamgu = !['국어', '수학', '영어'].includes(majorCat);
                let detailKeyUnitView = isTamgu ? info.subUnit : info.beh;
                if (!detailKeyUnitView || detailKeyUnitView === '-' || detailKeyUnitView === 'null') detailKeyUnitView = '분류없음';

                if (!radarStats[majorCat].units[u].details[detailKeyUnitView]) radarStats[majorCat].units[u].details[detailKeyUnitView] = { o: 0, total: 0 };
                radarStats[majorCat].units[u].details[detailKeyUnitView].total++;
                if (isO) radarStats[majorCat].units[u].details[detailKeyUnitView].o++;

                if (b && b !== '-' && b !== 'null' && b !== '기타' && b !== '분류없음') {
                    if (!radarStats[majorCat].behaviors[b]) radarStats[majorCat].behaviors[b] = { o: 0, total: 0, behKey: info.behKey, qSubj: info.qSubj, details: {} };
                    radarStats[majorCat].behaviors[b].total++;
                    if (isO) radarStats[majorCat].behaviors[b].o++;

                    if (!radarStats[majorCat].behaviors[b].details[u]) radarStats[majorCat].behaviors[b].details[u] = { o: 0, total: 0 };
                    radarStats[majorCat].behaviors[b].details[u].total++;
                    if (isO) radarStats[majorCat].behaviors[b].details[u].o++;
                }
            }
        });

        window.__radarStats = radarStats;
        window.__renderRadarChartUI();

        const findRowStrict = (targetName) => {
            if (!targetName) return null;
            const target = normalizeSubj(targetName);
            return myCurrentErrata.find(e => normalizeSubj(e.subject) === target);
        };

        const korRow = findRowStrict(scoreInfo.kor_choice) || myCurrentErrata.find(e => ['화법과작문', '언어와매체'].includes(normalizeSubj(e.subject))) || findRowStrict('국어');
        const mathRow = findRowStrict(scoreInfo.math_choice) || myCurrentErrata.find(e => ['미적분', '기하', '확률과통계'].includes(normalizeSubj(e.subject))) || findRowStrict('수학');
        const engRow = findRowStrict('영어');
        const tam1Row = findRowStrict(scoreInfo.tam1_name);
        const tam2Row = findRowStrict(scoreInfo.tam2_name);

        // 💡 답안 자료가 있는 시험이면 [선택 비율 ①~⑤] 칸을 더함 (없으면 예전 화면 그대로)
        const ansInfo = await ansEarly;
        if (isStale()) return;

        const renderSection = (title, subtitle, qStart, qEnd, errataRow, statKey, infoKey) => {
            if (!errataRow) return '';
            let hasData = false;
            for (let i = qStart; i <= qEnd; i++) { if (errataRow[`q${i}`]) { hasData = true; break; } }
            if (!hasData) return '';

            let rowsHtml = '';
            const sid0 = 'errata-' + Math.random().toString(36).substr(2, 9);
            let infoPx = 0; // 💡 이 묶음에서 가장 긴 출제 영역 글자 폭(어림) → 칸 폭 자동
            for (let i = qStart; i <= qEnd; i++) {
                const ox = String(errataRow[`q${i}`] || "").trim();
                if (!ox) continue;
                const isO = (ox === 'O' || ox === '○' || ox === 'o');
                const oxColor = isO ? '#3498db' : '#e74c3c';
                const oxBg = isO ? '#fff' : '#fdf3f2';
                const stat = (stats[statKey] && stats[statKey][i]) ? stats[statKey][i] : { o: 0, total: 0 };
                const rate = stat.total > 0 ? Math.round((stat.o / stat.total) * 1000) / 10 : 0;
                const barColor = rate >= 80 ? '#2ecc71' : (rate >= 50 ? '#f1c40f' : '#e74c3c');

                let qInfo = '-';
                if (infoKey === '수학공통') qInfo = (qInfoMap['수학1']?.[i]) || (qInfoMap['수학2']?.[i]) || (qInfoMap['수학']?.[i]) || (qInfoMap['수학공통']?.[i]) || (qInfoMap['공통']?.[i]) || '-';
                else if (infoKey === '국어공통') qInfo = (qInfoMap['국어']?.[i]) || (qInfoMap['국어공통']?.[i]) || (qInfoMap['공통']?.[i]) || '-';
                else qInfo = (qInfoMap[infoKey] && qInfoMap[infoKey][i]) || '-';

                if (!ansInfo) {
                    rowsHtml += `<tr style="background:${oxBg}; border-bottom: 1px solid #f1f2f6;"><td style="padding:8px 5px; text-align:center; font-weight:bold; color:#7f8c8d; width:50px;">${i}</td><td style="padding:8px 5px; text-align:center; font-weight:900; color:${oxColor}; font-size:15px; width:60px;">${isO?'O':'X'}</td><td style="padding:8px 10px; text-align:left; color:#34495e; font-size:12px;">${qInfo}</td><td style="padding:8px 10px; text-align:right; font-size:12px; color:#2c3e50; width:120px;"><div style="display:flex; align-items:center; justify-content:flex-end; gap:8px;"><span style="width:35px; text-align:right;">${rate}%</span><div style="width:50px; height:6px; background:#ecf0f1; border-radius:3px; overflow:hidden;"><div style="width:${rate}%; height:100%; background:${barColor};"></div></div></div></td><td style="padding:8px 10px; text-align:right; font-size:11px; color:#95a5a6; width:70px;">${stat.o}/${stat.total}</td></tr>`;
                    continue;
                }
                // 💡 답안 자료가 있을 때: ☑ 꼭 맞힐 문항 | 문항 | O/X | 내 답 | 정답(배점) | 출제 영역 | 정답률(O/응시) | ①~⑤
                const ad = `data-sec="${statKey}" data-q="${i}"`;
                { const t = String(qInfo).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); let w = /<span|<b|<div/.test(String(qInfo)) ? 34 : 14; for (const ch of t) w += /[\u3131-\uD79D]/.test(ch) ? 12.2 : 6.8; if (w > infoPx) infoPx = w; }
                const rateTxt = rate >= 80 ? '#1e8449' : (rate >= 50 ? '#b9770e' : '#c0392b');
                rowsHtml += `<tr class="ans-row" data-o="${isO ? 1 : 0}" style="background:${oxBg}; border-bottom: 1px solid #f1f2f6;">
                    <td style="text-align:center; padding-left:10px;"><input type="checkbox" class="goal-chk" data-sid="${sid0}" ${ad} data-o="${isO ? 1 : 0}" data-rate="${rate}" data-pt="" onchange="window.__goalCalc('${sid0}')" title="꼭 맞힐 문항" style="width:16px; height:16px; cursor:pointer; accent-color:#2c3e50;"></td>
                    <td style="padding:8px 4px; text-align:center; font-weight:bold; color:#7f8c8d; width:40px;">${i}</td>
                    <td style="padding:8px 4px; text-align:center; font-weight:900; color:${oxColor}; font-size:15px; width:44px;">${isO?'O':'X'}</td>
                    <td class="ans-my" ${ad} style="text-align:center; font-size:18px; font-weight:500; color:#bdc3c7;">…</td>
                    <td class="ans-key" ${ad} style="text-align:center; font-size:18px; font-weight:500; color:#bdc3c7;">…</td>
                    <td class="ans-pt" ${ad} data-o="${isO ? 1 : 0}" style="text-align:center; font-size:11.5px; color:#bdc3c7; border-right:1px solid #f1f2f6;">…</td>
                    <td style="padding:6px 8px 6px 14px; text-align:left; color:#34495e; font-size:12px; line-height:1.4; word-break:keep-all; overflow-wrap:anywhere;" title="${String(qInfo).replace(/<[^>]*>/g, ' ').replace(/"/g, '&quot;').replace(/\s+/g, ' ').trim()}">${qInfo}</td>
                    <td style="padding:6px 8px;" title="정답률 ${rate}% (정오표 기준, 맞힌 ${stat.o}명 / 응시 ${stat.total}명)"><div style="display:flex; align-items:baseline; justify-content:space-between; gap:4px;"><b style="font-size:14px; color:${rateTxt};">${rate}%</b><span style="font-size:10px; color:#95a5a6;">${stat.o}/${stat.total}</span></div><div style="height:6px; background:#ecf0f1; border-radius:4px; overflow:hidden; margin-top:3px;"><div style="width:${rate}%; height:100%; background:${barColor};"></div></div></td>
                    ${[1, 2, 3, 4, 5].map(c => `<td class="ans-c" ${ad} data-i="${c}" style="text-align:center; padding:6px 8px; color:#d5d8dc; font-size:13px;">…</td>`).join('')}
                </tr>`;
            }

            const sectionId = sid0;
            const infoHeader = (infoKey === '수학공통' || infoKey === '국어공통' || infoKey === '영어' || infoKey === '미적분' || infoKey === '기하' || infoKey === '확률과통계' || infoKey === '화법과작문' || infoKey === '언어와매체') ? '출제 영역 (과목 / 대단원)' : '출제 영역 (대단원 - 소단원)';

            if (ansInfo) {
                const thS = 'padding: 10px 4px; text-align:center; color:#95a5a6; font-size:11px;';
                return `<div style="border: 1px solid #dee2e6; border-radius: 8px; margin-bottom: 10px; overflow:hidden; background:#fff;">
                    <div onclick="const el = document.getElementById('${sectionId}'); el.style.display = el.style.display === 'none' ? 'block' : 'none';" style="padding: 12px 15px; background: #fbfbfc; cursor: pointer; display: flex; flex-wrap:wrap; gap:6px 12px; align-items: center;">
                        <div style="font-weight: bold; color: #2c3e50; font-size: 14px;">${title}</div>
                        <span class="sec-wrong" data-sid="${sectionId}" style="font-size:12px; color:#c0392b; font-weight:bold;"></span>
                        <span class="sec-goal" data-sid="${sectionId}" style="font-size:12px; color:#2c3e50;"></span>
                        <div style="font-size: 11px; color: #7f8c8d; margin-left:auto;">${subtitle}</div>
                    </div>
                    <div id="${sectionId}" style="display: none; padding: 0; overflow-x:auto;">
                        <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px; padding:10px 12px; background:#f8f9fa; border-top:1px solid #f1f2f6; font-size:12px;">
                            <b style="color:#2c3e50;">☑ 꼭 맞힐 문항</b>
                            <button onclick="window.__goalAuto('${sectionId}', 70)" style="border:1px solid #2c3e50; background:#fff; color:#2c3e50; border-radius:6px; padding:4px 10px; font-size:11px; font-weight:bold; cursor:pointer;">정답률 70% 이상 자동 체크</button>
                            <button onclick="window.__goalAuto('${sectionId}', null)" style="border:1px solid #dee2e6; background:#fff; color:#7f8c8d; border-radius:6px; padding:4px 10px; font-size:11px; font-weight:bold; cursor:pointer;">모두 해제</button>
                            <span style="color:#95a5a6; font-size:11px;">저장되지 않고 화면에서만 계산해요</span>
                            <button class="wrong-only" onclick="window.__wrongOnly('${sectionId}', this)" style="margin-left:auto; border:1px solid #c0392b; background:#fff; color:#c0392b; border-radius:6px; padding:4px 10px; font-size:11px; font-weight:bold; cursor:pointer;">틀린 문항만 보기</button>
                        </div>
                        <table style="width: 100%; border-collapse: collapse; margin-bottom: 0; min-width:1000px; table-layout:fixed;"><colgroup><col style="width:46px;"><col style="width:56px;"><col style="width:54px;"><col style="width:62px;"><col style="width:62px;"><col style="width:54px;"><col style="width:${Math.round(Math.min(460, Math.max(300, infoPx + 22)))}px;"><col style="width:120px;"><col><col><col><col><col></colgroup><thead><tr style="border-bottom: 2px solid #dee2e6; background: #fff;">
                            <th style="${thS} padding-left:10px;" title="꼭 맞힐 문항">☑</th><th style="${thS}">문항</th><th style="${thS}">O/X</th><th style="${thS} color:#2c3e50;">내 답</th><th style="${thS} color:#1e8449;">정답</th><th style="${thS}">배점</th>
                            <th style="padding: 10px 8px 10px 14px; text-align:left; color:#95a5a6; font-size:11px;">${infoHeader}</th><th style="${thS}">정답률</th>
                            ${['①', '②', '③', '④', '⑤'].map(m => `<th style="padding: 10px 4px; text-align:center; color:#7f8c8d; font-size:14px;" title="이 번호를 고른 학생 비율 (초록 = 정답, 빨강 = 가장 많이 고른 오답(10% 이상), 테두리 = 내 답)">${m}</th>`).join('')}
                        </tr></thead><tbody>${rowsHtml}</tbody></table>
                    </div></div>`;
            }
            return `<div style="border: 1px solid #dee2e6; border-radius: 8px; margin-bottom: 10px; overflow:hidden; background:#fff;"><div onclick="const el = document.getElementById('${sectionId}'); el.style.display = el.style.display === 'none' ? 'block' : 'none';" style="padding: 12px 15px; background: #fbfbfc; cursor: pointer; display: flex; justify-content: space-between; align-items: center; transition: background 0.2s;"><div style="font-weight: bold; color: #2c3e50; font-size: 14px;">${title}</div><div style="font-size: 11px; color: #7f8c8d;">${subtitle}</div></div><div id="${sectionId}" style="display: none; padding: 0; overflow-x:auto;"><table style="width: 100%; border-collapse: collapse; margin-bottom: 0;"><thead><tr style="border-bottom: 2px solid #dee2e6; background: #fff;"><th style="padding: 10px 5px; text-align:center; color:#95a5a6; font-size:11px;">문항</th><th style="padding: 10px 5px; text-align:center; color:#95a5a6; font-size:11px;">O/X</th><th style="padding: 10px; text-align:left; color:#95a5a6; font-size:11px;">${infoHeader}</th><th style="padding: 10px; text-align:right; color:#95a5a6; font-size:11px;">정답률</th><th style="padding: 10px; text-align:right; color:#95a5a6; font-size:11px;">O/응시</th></tr></thead><tbody>${rowsHtml}</tbody></table></div></div>`;
        };

        let html = '';
        html += renderSection('국어 공통', '문항 1~34 ▼', 1, 34, korRow, '국어공통', '국어공통');
        if (scoreInfo.kor_choice) html += renderSection('국어 선택', `문항 35~45 · ${scoreInfo.kor_choice} ▼`, 35, 45, korRow, normalizeSubj(scoreInfo.kor_choice), normalizeSubj(scoreInfo.kor_choice));
        html += renderSection('수학 공통', '문항 1~22 ▼', 1, 22, mathRow, '수학공통', '수학공통');
        if (scoreInfo.math_choice) html += renderSection('수학 선택', `문항 23~30 · ${scoreInfo.math_choice} ▼`, 23, 30, mathRow, normalizeSubj(scoreInfo.math_choice), normalizeSubj(scoreInfo.math_choice));
        html += renderSection('영어', '문항 1~45 ▼', 1, 45, engRow, '영어', '영어');
        if (scoreInfo.tam1_name) html += renderSection(`탐구 (${scoreInfo.tam1_name})`, '문항 1~20 ▼', 1, 20, tam1Row, normalizeSubj(scoreInfo.tam1_name), normalizeSubj(scoreInfo.tam1_name));
        if (scoreInfo.tam2_name) html += renderSection(`탐구 (${scoreInfo.tam2_name})`, '문항 1~20 ▼', 1, 20, tam2Row, normalizeSubj(scoreInfo.tam2_name), normalizeSubj(scoreInfo.tam2_name));
        container.innerHTML = html || '<div style="text-align:center; padding:20px; color:#7f8c8d;">해당 시험의 정오표 데이터가 없습니다.</div>';
        if (ansInfo && html) window.__fillAnsCells(container, ansInfo, studentId).catch(e => console.warn('답안 분포 표시 실패(무시):', e));

    } catch (err) {
        console.error(err);
        if (isStale()) return;
        const box = window.__gradeErrorBox('정오표를 분석하지 못했습니다.', err);
        container.innerHTML = box;
        if (vulnArea) vulnArea.innerHTML = box;
    }
};

// =========================================================
// 💡 [UI 렌더링] 누적 토글 스위치버튼 추가
// =========================================================
window.__switchRadarType = function(type) { window.__radarCurrentType = type; window.__renderRadarChartUI(); };
window.__switchRadarSubj = function(subj) { window.__radarCurrentSubj = subj; window.__renderRadarChartUI(); };

window.__renderRadarChartUI = function() {
    const area = document.getElementById('vulnerability-area');
    if (!area || !window.__radarStats) return;

    const subjs = Object.keys(window.__radarStats);
    if (subjs.length === 0) {
        area.innerHTML = '<div style="padding:20px; color:#95a5a6; text-align:center;">분석 가능한 데이터가 없습니다.</div>';
        return;
    }

    if (!window.__radarCurrentSubj || !subjs.includes(window.__radarCurrentSubj)) {
        window.__radarCurrentSubj = subjs[0];
    }

    const subj = window.__radarCurrentSubj;
    const type = window.__radarCurrentType || 'unit';
    const isCumul = window.__isCumulativeRadar; // 누적 상태 확인

    const btnSty = (isActive, bg) => `padding:6px 15px; border-radius:20px; border:1px solid ${isActive?bg:'#dee2e6'}; cursor:pointer; font-size:12px; font-weight:bold; transition:0.2s; background:${isActive?bg:'#f8f9fa'}; color:${isActive?'#fff':'#7f8c8d'};`;
    const cumulBtnSty = `padding:6px 16px; border-radius:8px; border:none; cursor:pointer; font-size:13px; font-weight:bold; transition:0.2s; background:${isCumul ? '#e74c3c' : '#f1f2f6'}; color:${isCumul ? '#fff' : '#7f8c8d'}; box-shadow:${isCumul ? '0 2px 4px rgba(231,76,60,0.2)' : 'none'};`;

    // 💡 [추가된 부분] 학생의 전체 시험 목록을 가져와서 셀렉트 박스(드롭다운) 옵션 만들기
    const scores = window.__currentStudentScores || [];
    const examOptionsHtml = scores.map(s => `<option value="${s.exam_label}" ${s.exam_label === window.__currentSummaryExam ? 'selected' : ''}>${s.exam_label}</option>`).join('');

    let tabsHtml = subjs.map(s => {
        const isActive = s === subj;
        const bg = isActive ? '#3498db' : '#f8f9fa';
        const color = isActive ? '#fff' : '#7f8c8d';
        const border = isActive ? 'none' : '1px solid #dee2e6';
        return `<button onclick="window.__switchRadarSubj('${s}')" style="padding:6px 18px; border-radius:20px; border:${border}; cursor:pointer; font-size:13px; font-weight:bold; transition:0.2s; background:${bg}; color:${color}; margin-right:8px;">${s}</button>`;
    }).join('');

    area.innerHTML = `
        <div style="background:#ffffff; border-radius:12px; padding:25px; color:#2c3e50; border: 1px solid #dee2e6;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:15px; margin-bottom:20px;">
                <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">

                    <!-- 💡 [추가된 부분] 시험 선택 드롭다운 배치 -->
                    <select onchange="window.__changeSummaryExam(this.value)" style="padding:6px 12px; border-radius:8px; border:1px solid #bdc3c7; background:#fff; font-weight:bold; cursor:pointer; font-size:13px; color:#2c3e50; box-shadow:0 2px 4px rgba(0,0,0,0.02);">
                        ${examOptionsHtml}
                    </select>

                    <button onclick="window.__toggleCumulativeRadar()" style="${cumulBtnSty}">
                        ${isCumul ? '📈 전체 누적' : '📄 해당 시험만'}
                    </button>
                    <div style="width:1px; height:20px; background:#dee2e6; margin:0 5px;"></div>
                    <div>${tabsHtml}</div>
                </div>
                <div style="display:flex; gap:5px;">
                    <button onclick="window.__switchRadarType('unit')" style="${btnSty(type==='unit', '#2980b9')}">단원별 성취도</button>
                    <button onclick="window.__switchRadarType('beh')" style="${btnSty(type==='beh', '#9b59b6')}">행동영역 보기</button>
                </div>
            </div>

            <div style="position:relative; height:350px; width:100%; max-width:650px; margin:0 auto;">
                <canvas id="radarChartCanvas"></canvas>
            </div>

            <div id="radar-detail-panel" style="margin-top:30px; background:#fbfbfc; border-radius:10px; padding:20px; border:1px solid #dee2e6; display:none; box-shadow: 0 4px 6px rgba(0,0,0,0.02);">
            </div>
        </div>
    `;

    setTimeout(() => { window.__renderRadarChartCanvas(); }, 50);
};

// =========================================================
// 💡 [글씨 색 복구] 캔버스 컬러 배정 및 라벨 렌더러
// =========================================================
window.__renderRadarChartCanvas = function() {
    const ctx = document.getElementById('radarChartCanvas');
    if (!ctx || !window.__radarStats) return;

    const subj = window.__radarCurrentSubj;
    const type = window.__radarCurrentType || 'unit';
    let dataObj = window.__radarStats[subj]?.[type === 'unit' ? 'units' : 'behaviors'] || {};

    if (Object.keys(dataObj).length === 0 && type === 'beh') {
        const p = document.getElementById('radar-detail-panel');
        p.style.display = 'block';
        p.innerHTML = `<div style="text-align:center; padding:20px; color:#e74c3c; font-weight:bold;">해당 과목은 분석 가능한 행동영역 데이터가 없습니다.</div>`;
        if (window.__radarChartInstance) window.__radarChartInstance.destroy();
        return;
    }

    let labels = Object.keys(dataObj).filter(k => k !== '기타' && k !== '분류없음' && k !== '');

    labels.sort((a, b) => {
        if (type === 'unit') {
            return (dataObj[a]?.unitKey ?? 9999) - (dataObj[b]?.unitKey ?? 9999);
        } else {
            const keyA = String(dataObj[a]?.behKey || 'Z');
            const keyB = String(dataObj[b]?.behKey || 'Z');
            return keyA.localeCompare(keyB, 'en');
        }
    });

    const dataPoints = labels.map(l => {
        return dataObj[l].total > 0 ? Math.round((dataObj[l].o / dataObj[l].total) * 100) : 0;
    });

    // 💡 [오류 해결 2] 예전의 화려한 세부 과목별 컬러 배정 함수 부활!
    const BEH_COLORS = ['#9b59b6', '#e67e22', '#1abc9c', '#e74c3c', '#3498db', '#f1c40f'];
    const getLabelColor = (label, majorSubj, index) => {
        if (type === 'beh') return BEH_COLORS[index % BEH_COLORS.length];

        const info = dataObj[label];
        const qSubj = info?.qSubj || majorSubj;

        if (majorSubj === '국어') {
            if (['화법과작문', '언어와매체'].includes(qSubj)) return '#f39c12'; // 선택(주황)
            if (/(시|소설|극|수필|문학|갈래)/.test(label)) return '#2ecc71'; // 문학(초록)
            return '#3498db'; // 독서/공통(파랑)
        } else if (majorSubj === '수학') {
            if (['미적분', '기하', '확률과통계'].includes(qSubj)) return '#f39c12'; // 선택(주황)
            if (qSubj === '수학2' || /(극한|연속|미분|적분)/.test(label)) return '#2ecc71'; // 수2(초록)
            if (qSubj === '수학1' || /(지수|로그|삼각|수열)/.test(label)) return '#3498db'; // 수1(파랑)
            return '#27ae60';
        }
        return '#3498db';
    };

    const pointColors = labels.map((l, i) => getLabelColor(l, subj, i));

    if (window.__radarChartInstance) window.__radarChartInstance.destroy();

    window.__renderRadarDetails = (unitNamesArray, activeUnit) => {
        const panel = document.getElementById('radar-detail-panel');
        if (!unitNamesArray || unitNamesArray.length === 0) { panel.style.display = 'none'; return; }
        panel.style.display = 'block';
        const target = activeUnit || unitNamesArray[0];

        if (window.__radarChartInstance) {
            const ds = window.__radarChartInstance.data.datasets[0];
            ds.pointRadius = labels.map(l => l === target ? 8 : 5);
            ds.pointBorderColor = labels.map(l => l === target ? '#2c3e50' : '#fff');
            window.__radarChartInstance.update();
        }

        let html = '';
        if (unitNamesArray.length > 1) {
            html += `<div style="margin-bottom:15px; padding:10px; background:#fdf3f2; border-radius:8px; border:1px dashed #e74c3c;"><div style="font-size:12px; color:#e74c3c; font-weight:bold; margin-bottom:8px;">🚨 겹쳐있는 취약점(0%)을 선택하세요:</div><div style="display:flex; gap:5px; flex-wrap:wrap;">`;
            unitNamesArray.forEach(u => {
                const isAct = (u === target);
                html += `<button onclick="window.__renderRadarDetails(${JSON.stringify(unitNamesArray).replace(/"/g, '&quot;')}, '${u}')" style="padding:4px 10px; border-radius:15px; border:1px solid #e74c3c; background:${isAct?'#e74c3c':'#fff'}; color:${isAct?'#fff':'#e74c3c'}; font-size:11px; cursor:pointer;">${u}</button>`;
            });
            html += `</div></div>`;
        }

        const dTitle = type === 'unit' ? '세부 영역 분석' : '단원별 득점 비중';
        const isCumulText = window.__isCumulativeRadar ? '<span style="font-size:12px; color:#e74c3c; border:1px solid #e74c3c; padding:2px 6px; border-radius:4px; margin-left:8px;">누적</span>' : '';
        html += `<h4 style="margin:0 0 15px 0; color:#3498db; font-size:15px; display:flex; align-items:center;">🔍 [${target}] ${dTitle} ${isCumulText}</h4>`;

        const details = dataObj[target].details || {};
        Object.keys(details).forEach(dk => {
            const st = details[dk];
            const rt = st.total > 0 ? Math.round((st.o / st.total) * 100) : 0;
            let bc = rt < 50 ? '#e74c3c' : (rt < 100 ? '#f1c40f' : '#2ecc71');
            html += `<div style="margin-bottom:10px;"><div style="display:flex; justify-content:space-between; font-size:12px; margin-bottom:4px;"><span>${dk}</span><b>${rt}% (${st.o}/${st.total})</b></div><div style="width:100%; height:6px; background:#eee; border-radius:3px; overflow:hidden;"><div style="width:${rt}%; height:100%; background:${bc}; transition:0.3s;"></div></div></div>`;
        });
        panel.innerHTML = html;
    };

    window.__radarChartInstance = new Chart(ctx, {
        type: 'radar',
        data: {
            labels: labels,
            datasets: [{
                data: dataPoints,
                backgroundColor: type==='beh'?'rgba(155, 89, 182, 0.1)':'rgba(52, 152, 219, 0.1)',
                borderColor: type==='beh'?'#9b59b6':'#3498db',
                pointBackgroundColor: pointColors,
                pointBorderColor: '#fff',
                pointRadius: 5,
                borderWidth: 2
            }]
        },
        options: {
            responsive: true, maintainAspectRatio: false,
            onClick: (e, el) => {
                if (el && el.length > 0) {
                    const idx = el[0].index;
                    let overlaps = dataPoints[idx] === 0 ? labels.filter((l, i) => dataPoints[i] === 0) : [labels[idx]];
                    window.__renderRadarDetails(overlaps, labels[idx]);
                }
            },
            onHover: (e, el) => { e.native.target.style.cursor = el[0] ? 'pointer' : 'default'; },
            scales: {
                r: {
                    beginAtZero: true, max: 100, ticks: { display: false },
                    pointLabels: {
                        // 💡 [글씨 색 복구] 라벨 텍스트 색상에 함수를 다시 입혀서 출력!
                        color: (context) => getLabelColor(context.label, subj, labels.indexOf(context.label)),
                        font: { size: 12, weight: 'bold' }
                    }
                }
            },
            plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => `${c.label}: ${c.raw}%` } } }
        }
    });

    if (labels.length > 0) {
        let minV = Math.min(...dataPoints);
        let minLabels = labels.filter((l, i) => dataPoints[i] === minV);
        window.__renderRadarDetails(minLabels, minLabels[0]);
    }
};

// =========================================================
// 💡 추이 & 그래프 로직 (UI 렌더링 - 히든 등수 메뉴 추가)
// =========================================================
window.__renderGradeTrendUI = function() {
    const container = document.getElementById('grade-trend-container');
    if (!container) return;

    const btnSty = (isActive, bg, fg) => `border:1px solid #dee2e6; padding:5px 12px; border-radius:4px; cursor:pointer; font-size:11px; font-weight:bold; background:${isActive ? bg : 'transparent'}; color:${isActive ? '#fff' : fg}; transition:0.2s;`;

    // 시험 종류 토글 버튼 스타일
    const examTglBtn = (key) => {
        const isOn = window.__examTypeToggles[key];
        const colors = { '더프': '#34495e', '오메가': '#e67e22', '전대실모': '#27ae60', '평가원': '#2980b9', '기타': '#7f8c8d' };
        return `<button onclick="window.__toggleExamType('${key}')" style="border:1px solid ${isOn ? colors[key] : '#dee2e6'}; padding:6px 15px; border-radius:8px; cursor:pointer; font-size:12px; font-weight:bold; background:${isOn ? colors[key] : '#fff'}; color:${isOn ? '#fff' : '#bdc3c7'}; transition:0.2s; margin-right:5px;">${isOn ? '✅' : '⬜'} ${key}</button>`;
    };

    const tglBtn = (key, label) => {
        const isOn = window.__toggles[key];
        const displayLabel = label.replace('30%', window.__cutoffPercent + '%');
        return `<button onclick="window.__toggleCutoff('${key}')" style="border:1px solid ${isOn ? '#3498db' : '#dee2e6'}; padding:5px 12px; border-radius:20px; cursor:pointer; font-size:11px; font-weight:bold; background:${isOn ? '#e8f4f8' : '#fff'}; color:${isOn ? '#2980b9' : '#7f8c8d'}; transition:0.2s;">${displayLabel}</button>`;
    };

    const latestScore = window.__currentStudentScores[window.__currentStudentScores.length - 1] || {};
    const kLabel = latestScore.kor_choice ? `국어(${window.__esc(latestScore.kor_choice)})` : '국어';
    const mLabel = latestScore.math_choice ? `수학(${window.__esc(latestScore.math_choice)})` : '수학';
    const t1Label = latestScore.tam1_name ? `탐구1(${window.__esc(latestScore.tam1_name)})` : '탐구1';
    const t2Label = latestScore.tam2_name ? `탐구2(${window.__esc(latestScore.tam2_name)})` : '탐구2';

    // 과목 켜기/끄기 버튼
    const subjBtn = (id, label, color) => {
        const isOn = window.__subjectToggles[id];
        return `<button onclick="window.__toggleSubject('${id}')" style="background:${isOn ? color : '#f1f2f6'}; color:${isOn ? '#fff' : '#bdc3c7'}; border:1px solid ${isOn ? color : '#dee2e6'}; padding:4px 12px; border-radius:15px; font-size:11px; font-weight:bold; cursor:pointer; transition:0.2s;">${label}</button>`;
    };

    // 💡 [신규 로직] 선택된 시험 기준 국어 등수 자동 계산
    const targetExam = window.__currentSummaryExam; // 현재 요약/조회 중인 시험 기준
    const currentStudentScore = window.__currentStudentScores.find(s => s.exam_label === targetExam) || {};
    const allTargetExamScores = window.__examPool(targetExam); // 💡 외부생은 [외부생 포함]을 눌렀을 때만

// =================================================================
// 1. 국어 등수 및 백분위 계산
// =================================================================
// (1) 원점수 기준 (기존)
const myKorTotal = Number(currentStudentScore.kor_raw_total) || 0;
let korTotalRank = '-', korTotalCount = 0;
if (myKorTotal > 0) {
    const korScores = allTargetExamScores.map(s => Number(s.kor_raw_total)).filter(v => v > 0).sort((a, b) => b - a);
    korTotalCount = korScores.length;
    korTotalRank = korScores.indexOf(myKorTotal) + 1;
}
const myKorChoice = currentStudentScore.kor_choice;
let korChoiceRank = '-', korChoiceCount = 0;
if (myKorTotal > 0 && myKorChoice) {
    const korChoiceScores = allTargetExamScores.filter(s => window.__sameSubj(s.kor_choice, myKorChoice)).map(s => Number(s.kor_raw_total)).filter(v => v > 0).sort((a, b) => b - a);
    korChoiceCount = korChoiceScores.length;
    korChoiceRank = korChoiceScores.indexOf(myKorTotal) + 1;
}

// (2) 💡 예상 백분위 기준 (추가)
const myKorPct = Number(currentStudentScore.kor_exp_pct) || 0;
let korTotalPctRank = '-', korTotalPctCount = 0;
if (myKorPct > 0) {
    const korPctScores = allTargetExamScores.map(s => Number(s.kor_exp_pct)).filter(v => v > 0).sort((a, b) => b - a);
    korTotalPctCount = korPctScores.length;
    korTotalPctRank = korPctScores.indexOf(myKorPct) + 1;
}
let korChoicePctRank = '-', korChoicePctCount = 0;
if (myKorPct > 0 && myKorChoice) {
    const korChoicePctScores = allTargetExamScores.filter(s => window.__sameSubj(s.kor_choice, myKorChoice)).map(s => Number(s.kor_exp_pct)).filter(v => v > 0).sort((a, b) => b - a);
    korChoicePctCount = korChoicePctScores.length;
    korChoicePctRank = korChoicePctScores.indexOf(myKorPct) + 1;
}


// =================================================================
// 2. 수학 등수 및 백분위 계산
// =================================================================
// (1) 원점수 기준 (기존)
const myMathTotal = Number(currentStudentScore.math_raw_total) || 0;
let mathTotalRank = '-', mathTotalCount = 0;
if (myMathTotal > 0) {
    const mathScores = allTargetExamScores.map(s => Number(s.math_raw_total)).filter(v => v > 0).sort((a, b) => b - a);
    mathTotalCount = mathScores.length;
    mathTotalRank = mathScores.indexOf(myMathTotal) + 1;
}
const myMathChoice = currentStudentScore.math_choice;
let mathChoiceRank = '-', mathChoiceCount = 0;
if (myMathTotal > 0 && myMathChoice) {
    const mathChoiceScores = allTargetExamScores.filter(s => window.__sameSubj(s.math_choice, myMathChoice)).map(s => Number(s.math_raw_total)).filter(v => v > 0).sort((a, b) => b - a);
    mathChoiceCount = mathChoiceScores.length;
    mathChoiceRank = mathChoiceScores.indexOf(myMathTotal) + 1;
}

// (2) 💡 예상 백분위 기준 (추가)
const myMathPct = Number(currentStudentScore.math_exp_pct) || 0; // 💡 DB 컬럼명 확인 필요
let mathTotalPctRank = '-', mathTotalPctCount = 0;
if (myMathPct > 0) {
    const mathPctScores = allTargetExamScores.map(s => Number(s.math_exp_pct)).filter(v => v > 0).sort((a, b) => b - a);
    mathTotalPctCount = mathPctScores.length;
    mathTotalPctRank = mathPctScores.indexOf(myMathPct) + 1;
}
let mathChoicePctRank = '-', mathChoicePctCount = 0;
if (myMathPct > 0 && myMathChoice) {
    const mathChoicePctScores = allTargetExamScores.filter(s => window.__sameSubj(s.math_choice, myMathChoice)).map(s => Number(s.math_exp_pct)).filter(v => v > 0).sort((a, b) => b - a);
    mathChoicePctCount = mathChoicePctScores.length;
    mathChoicePctRank = mathChoicePctScores.indexOf(myMathPct) + 1;
}


// =================================================================
// 3. 탐구 통합 등수 및 백분위 계산 로직
// =================================================================
// (1) 원점수 기준 탐구 함수 (기존)
const getCombinedTamRank = (targetTamName, myTamRaw) => {
    const tamScores = allTargetExamScores.reduce((acc, s) => {
        if (window.__sameSubj(s.tam1_name, targetTamName) && Number(s.tam1_raw) > 0) acc.push(Number(s.tam1_raw));
        if (window.__sameSubj(s.tam2_name, targetTamName) && Number(s.tam2_raw) > 0) acc.push(Number(s.tam2_raw));
        return acc;
    }, []).sort((a, b) => b - a);

    return {
        rank: tamScores.indexOf(myTamRaw) + 1,
        count: tamScores.length
    };
};

// (2) 💡 예상 백분위 기준 탐구 함수 (추가)
const getCombinedTamPctRank = (targetTamName, myTamPct) => {
    const tamPctScores = allTargetExamScores.reduce((acc, s) => {
        if (window.__sameSubj(s.tam1_name, targetTamName) && Number(s.tam1_exp_pct) > 0) acc.push(Number(s.tam1_exp_pct)); // 💡 DB 컬럼명 확인 필요
        if (window.__sameSubj(s.tam2_name, targetTamName) && Number(s.tam2_exp_pct) > 0) acc.push(Number(s.tam2_exp_pct)); // 💡 DB 컬럼명 확인 필요
        return acc;
    }, []).sort((a, b) => b - a);

    return {
        rank: tamPctScores.indexOf(myTamPct) + 1,
        count: tamPctScores.length
    };
};

// 학생 본인의 탐구 데이터 선언
const myTam1Name = currentStudentScore.tam1_name;
const myTam1Raw = Number(currentStudentScore.tam1_raw) || 0;
const myTam1Pct = Number(currentStudentScore.tam1_exp_pct) || 0; // 💡 추가

const myTam2Name = currentStudentScore.tam2_name;
const myTam2Raw = Number(currentStudentScore.tam2_raw) || 0;
const myTam2Pct = Number(currentStudentScore.tam2_exp_pct) || 0; // 💡 추가

// 학생 본인의 탐구1, 탐구2 등수 계산 (원점수 + 백분위 각각 진행)
const tam1Result = myTam1Name ? getCombinedTamRank(myTam1Name, myTam1Raw) : { rank: '-', count: 0 };
const tam2Result = myTam2Name ? getCombinedTamRank(myTam2Name, myTam2Raw) : { rank: '-', count: 0 };

const tam1PctResult = myTam1Name ? getCombinedTamPctRank(myTam1Name, myTam1Pct) : { rank: '-', count: 0 }; // 💡 추가
const tam2PctResult = myTam2Name ? getCombinedTamPctRank(myTam2Name, myTam2Pct) : { rank: '-', count: 0 }; // 💡 추가


// =================================================================
// 4. 전체 등수 및 반 등수 계산 (원점수 합산 vs 백분위 합산)
// =================================================================
const myClassGroup = window.__normGroup(currentStudentScore.class_group) || '미배정'; // 💡 HS-1반 · HS-2반 → HS

// -----------------------------------------------------------------
// [방법 A] 원점수 총합 기준 (기존)
// -----------------------------------------------------------------
const getRawSum = (s) => (Number(s.kor_raw_total)||0) + (Number(s.math_raw_total)||0) + (Number(s.tam1_raw)||0) + (Number(s.tam2_raw)||0);
const myRawSum = getRawSum(currentStudentScore);

let totalExamRank = '-', totalExamCount = 0;
if (myRawSum > 0) {
    const allRawSums = allTargetExamScores.map(s => getRawSum(s)).filter(v => v > 0).sort((a, b) => b - a);
    totalExamCount = allRawSums.length;
    totalExamRank = allRawSums.indexOf(myRawSum) + 1;
}

let classExamRank = '-', classExamCount = 0;
if (myRawSum > 0 && myClassGroup !== '미배정') {
    // 💡 [반 묶기] 원점수 · 백분위 반 등수 모두 같은 규칙 (정리한 반 이름이 같은 학생끼리, HS는 하나로)
    const groupScores = allTargetExamScores.filter(s => window.__normGroup(s.class_group) === myClassGroup);
    if (groupScores.length > 0) {
        const groupRawSums = groupScores.map(s => getRawSum(s)).filter(v => v > 0).sort((a, b) => b - a);
        classExamCount = groupRawSums.length;

        const myRankIdx = groupRawSums.indexOf(myRawSum);
        if (myRankIdx !== -1) {
            classExamRank = myRankIdx + 1;
        } else {
            groupRawSums.push(myRawSum);
            groupRawSums.sort((a, b) => b - a);
            classExamCount = groupRawSums.length;
            classExamRank = groupRawSums.indexOf(myRawSum) + 1;
        }
    }
}

// 💡 [방법 B] 예상 백분위 총합 기준 등수 계산 (국+수+탐(평균) 기준)
const getPctSum = (s) => {
    const korPct = Number(s.kor_exp_pct) || 0;
    const mathPct = Number(s.math_exp_pct) || 0;
    const tam1Pct = Number(s.tam1_exp_pct) || 0;
    const tam2Pct = Number(s.tam2_exp_pct) || 0;

    // 탐구 2과목 백분위의 평균 계산
    const tamAvgPct = (tam1Pct + tam2Pct) / 2;

    // 국어 + 수학 + 탐구평균
    return korPct + mathPct + tamAvgPct;
};

const myPctSum = getPctSum(currentStudentScore);

// (이하 totalExamPctRank, classExamPctRank 계산 로직은 기존과 100% 동일하게 유지)

// (1) 예상 백분위 합산 전체 등수
let totalExamPctRank = '-', totalExamPctCount = 0;
if (myPctSum > 0) {
    const allPctSums = allTargetExamScores.map(s => getPctSum(s)).filter(v => v > 0).sort((a, b) => b - a);
    totalExamPctCount = allPctSums.length;
    totalExamPctRank = allPctSums.indexOf(myPctSum) + 1;
}

// (2) 예상 백분위 합산 반 등수
let classExamPctRank = '-', classExamPctCount = 0;
if (myPctSum > 0 && myClassGroup !== '미배정') {
    // 💡 [반 묶기] 원점수 · 백분위 반 등수 모두 같은 규칙 (정리한 반 이름이 같은 학생끼리, HS는 하나로)
    const groupScores = allTargetExamScores.filter(s => window.__normGroup(s.class_group) === myClassGroup);
    if (groupScores.length > 0) {
        const groupPctSums = groupScores.map(s => getPctSum(s)).filter(v => v > 0).sort((a, b) => b - a);
        classExamPctCount = groupPctSums.length;

        const myPctRankIdx = groupPctSums.indexOf(myPctSum);
        if (myPctRankIdx !== -1) {
            classExamPctRank = myPctRankIdx + 1;
        } else {
            groupPctSums.push(myPctSum);
            groupPctSums.sort((a, b) => b - a);
            classExamPctCount = groupPctSums.length;
            classExamPctRank = groupPctSums.indexOf(myPctSum) + 1;
        }
    }
}

    // 💡 상담용 성적표에서 쓰도록 등수 기억
    window.__lastRanks = { exam: targetExam, group: myClassGroup, external: window.__includeExternal,
        rawTotal: [totalExamRank, totalExamCount], rawClass: [classExamRank, classExamCount],
        pctTotal: [totalExamPctRank, totalExamPctCount], pctClass: [classExamPctRank, classExamPctCount] };

    container.innerHTML = `
        <div style="background:#fff; padding:25px; border-radius:12px; border:1px solid #dee2e6; box-shadow:0 4px 6px rgba(0,0,0,0.02); margin-top:20px;">
            <div style="margin-bottom:20px; padding-bottom:15px; border-bottom:1px solid #f1f2f6;">
                <div style="font-size:13px; font-weight:bold; color:#7f8c8d; margin-bottom:10px;">📋 분석할 시험 선택</div>
                <div style="display:flex; flex-wrap:wrap; gap:5px;">
                    ${examTglBtn('더프')}
                    ${examTglBtn('오메가')}
                    ${examTglBtn('전대실모')}
                    ${examTglBtn('평가원')}
                    ${examTglBtn('기타')}
                </div>
            </div>

            <div style="display:flex; align-items:center; flex-wrap:wrap; gap:15px; margin-bottom:15px; position:relative;">
                <h4 style="margin:0; color:#2c3e50;">📈 성적 추이</h4>

                <div style="display:flex; gap:5px; background:#f1f2f6; padding:3px; border-radius:6px;">
                    <button onclick="window.__switchGView('graph')" style="${btnSty(window.__currentViewMode==='graph', '#2c3e50', '#7f8c8d')}">그래프</button>
                    <button onclick="window.__switchGView('table')" style="${btnSty(window.__currentViewMode==='table', '#2c3e50', '#7f8c8d')}">표</button>
                </div>
                ${window.__currentViewMode==='table' ? `<button onclick="window.__toggleTrendDelta()" title="바로 위 줄(그래프의 바로 앞 점) 시험과 비교" style="border:1px solid ${window.__trendDeltaOn ? '#e74c3c' : '#dee2e6'}; padding:5px 12px; border-radius:20px; cursor:pointer; font-size:11px; font-weight:bold; background:${window.__trendDeltaOn ? '#fdedec' : '#fff'}; color:${window.__trendDeltaOn ? '#c0392b' : '#7f8c8d'};">${window.__trendDeltaOn ? '✅' : '⬜'} ▲▼ 표시</button>` : ''}

                <div style="display:flex; gap:5px; background:#f1f2f6; padding:3px; border-radius:6px;">
                    <button onclick="window.__switchGMode('pct')" style="${btnSty(window.__currentGradeMode==='pct', '#3498db', '#7f8c8d')}">백분위</button>
                    <button onclick="window.__switchGMode('raw')" style="${btnSty(window.__currentGradeMode==='raw', '#3498db', '#7f8c8d')}">원점수</button>
                </div>

                <div style="${window.__currentViewMode==='table' ? 'display:none;' : 'display:flex; align-items:center;'}">
                    <span style="font-size:12px; font-weight:bold; color:#2c3e50; background:#f8f9fa; padding:5px 12px; border-radius:6px; border:1px solid #dee2e6; box-shadow:inset 0 1px 2px rgba(0,0,0,0.02);">
                        🎯 비교 집단 상위
                        <input type="number" value="${window.__cutoffPercent}" min="1" max="100" step="1" onchange="window.__changeCutoffPercent(this.value)" style="width:40px; border:none; border-bottom:2px solid #3498db; background:transparent; text-align:center; font-weight:900; font-size:14px; color:#2980b9; outline:none; margin:0 3px;"> %
                    </span>
                </div>

                <div style="margin-left:auto; position:relative;" onmouseenter="document.getElementById('hidden-rank-menu').style.display='block';" onmouseleave="document.getElementById('hidden-rank-menu').style.display='none';">
                    <div style="cursor:pointer; padding:6px 15px; background:#fdfdfd; border:1px solid #dee2e6; border-radius:6px; font-size:12px; font-weight:bold; color:#34495e; transition:all 0.2s; box-shadow: 0 1px 2px rgba(0,0,0,0.02);" onmouseover="this.style.background='#f1f2f6'; this.style.borderColor='#bdc3c7';" onmouseout="this.style.background='#fdfdfd'; this.style.borderColor='#dee2e6';">
                        🏆 확인
                    </div>


<div id="hidden-rank-menu" style="display:none; position:absolute; top:100%; right:0; margin-top:5px; width:340px; max-width:88vw; background:#fff; border:1px solid #bdc3c7; border-radius:8px; box-shadow:0 8px 24px rgba(0,0,0,0.12); z-index:100; padding:15px; cursor:default;">

    <div style="font-size:11px; color:#95a5a6; margin-bottom:12px; font-weight:bold; border-bottom:1px dashed #ecf0f1; padding-bottom:6px;">
        📊 기준 시험: <span style="color:#2c3e50;">${window.__esc(targetExam || '-')}</span> · <span style="color:${window.__includeExternal ? '#e67e22' : '#27ae60'};">${window.__includeExternal ? '외부생 포함' : '원생만'}</span>
    </div>

    <div style="background:#f4f6f7; border-radius:6px; padding:10px; margin-bottom:8px; border:1px solid #ecf0f1;">
        <div style="font-size:11px; color:#7f8c8d; margin-bottom:6px; font-weight:bold; text-align:center;">🏆 국·수·탐 원점수 합산 기준</div>
        <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
            <span style="font-size:12px; font-weight:bold; color:#34495e;">전체 등수</span>
            <span style="color:#8e44ad; font-weight:900; font-size:13px;">${totalExamRank} / ${totalExamCount}명</span>
        </div>
        <div style="display:flex; justify-content:space-between;">
            <span style="font-size:12px; font-weight:bold; color:#34495e;">반 등수 <span style="font-size:10px; color:#95a5a6;">(${myClassGroup})</span></span>
            <span style="color:#27ae60; font-weight:900; font-size:13px;">${classExamRank} / ${classExamCount}명</span>
        </div>
    </div>

    <div style="background:#fdfbf7; border-radius:6px; padding:10px; margin-bottom:15px; border:1px solid #f9e7d0;">
        <div style="font-size:11px; color:#d35400; margin-bottom:6px; font-weight:bold; text-align:center;">🎯 국·수·탐 예상백분위 합산 기준</div>
        <div style="display:flex; justify-content:space-between; margin-bottom:6px;">
            <span style="font-size:12px; font-weight:bold; color:#34495e;">전체 등수</span>
            <span style="color:#e67e22; font-weight:900; font-size:13px;">${totalExamPctRank} / ${totalExamPctCount}명</span>
        </div>
        <div style="display:flex; justify-content:space-between;">
            <span style="font-size:12px; font-weight:bold; color:#34495e;">반 등수 <span style="font-size:10px; color:#95a5a6;">(${myClassGroup})</span></span>
            <span style="color:#d35400; font-weight:900; font-size:13px;">${classExamPctRank} / ${classExamPctCount}명</span>
        </div>
    </div>

    <div style="font-size:12px; font-weight:bold; color:#7f8c8d; margin-bottom:5px;">국어</div>
    <div style="display:flex; justify-content:space-between; margin-bottom:8px; font-size:12px;">
        <span>전체</span>
        <span>
            <span style="font-size:10px; color:#95a5a6;">원점수</span> <span style="color:#3498db; font-weight:900;">${korTotalRank}/${korTotalCount}명</span>
            <span style="margin:0 4px; color:#ecf0f1;">|</span>
            <span style="font-size:10px; color:#95a5a6;">백분위</span> <span style="color:#2980b9; font-weight:900;">${korTotalPctRank}/${korTotalPctCount}명</span>
        </span>
    </div>
    <div style="display:flex; justify-content:space-between; margin-bottom:15px; font-size:12px;">
        <span>${myKorChoice || '선택'}</span>
        <span>
            <span style="font-size:10px; color:#95a5a6;">원점수</span> <span style="color:#e74c3c; font-weight:900;">${korChoiceRank}/${korChoiceCount}명</span>
            <span style="margin:0 4px; color:#ecf0f1;">|</span>
            <span style="font-size:10px; color:#95a5a6;">백분위</span> <span style="color:#c0392b; font-weight:900;">${korChoicePctRank}/${korChoicePctCount}명</span>
        </span>
    </div>

    <div style="font-size:12px; font-weight:bold; color:#7f8c8d; margin-bottom:5px;">수학</div>
    <div style="display:flex; justify-content:space-between; margin-bottom:8px; font-size:12px;">
        <span>전체</span>
        <span>
            <span style="font-size:10px; color:#95a5a6;">원점수</span> <span style="color:#3498db; font-weight:900;">${mathTotalRank}/${mathTotalCount}명</span>
            <span style="margin:0 4px; color:#ecf0f1;">|</span>
            <span style="font-size:10px; color:#95a5a6;">백분위</span> <span style="color:#2980b9; font-weight:900;">${mathTotalPctRank}/${mathTotalPctCount}명</span>
        </span>
    </div>
    <div style="display:flex; justify-content:space-between; font-size:12px;">
        <span>${myMathChoice || '선택'}</span>
        <span>
            <span style="font-size:10px; color:#95a5a6;">원점수</span> <span style="color:#e74c3c; font-weight:900;">${mathChoiceRank}/${mathChoiceCount}명</span>
            <span style="margin:0 4px; color:#ecf0f1;">|</span>
            <span style="font-size:10px; color:#95a5a6;">백분위</span> <span style="color:#c0392b; font-weight:900;">${mathChoicePctRank}/${mathChoicePctCount}명</span>
        </span>
    </div>

    <div style="font-size:12px; font-weight:bold; color:#7f8c8d; margin-top:15px; margin-bottom:5px; border-top:1px dashed #ecf0f1; padding-top:10px;">탐구</div>
    <div style="display:flex; justify-content:space-between; margin-bottom:8px; font-size:12px;">
        <span>${myTam1Name || '탐구1'}</span>
        <span>
            <span style="font-size:10px; color:#95a5a6;">원점수</span> <span style="color:#27ae60; font-weight:900;">${tam1Result.rank}/${tam1Result.count}명</span>
            <span style="margin:0 4px; color:#ecf0f1;">|</span>
            <span style="font-size:10px; color:#95a5a6;">백분위</span> <span style="color:#16a085; font-weight:900;">${tam1PctResult.rank}/${tam1PctResult.count}명</span>
        </span>
    </div>
    <div style="display:flex; justify-content:space-between; font-size:12px;">
        <span>${myTam2Name || '탐구2'}</span>
        <span>
            <span style="font-size:10px; color:#95a5a6;">원점수</span> <span style="color:#f39c12; font-weight:900;">${tam2Result.rank}/${tam2Result.count}명</span>
            <span style="margin:0 4px; color:#ecf0f1;">|</span>
            <span style="font-size:10px; color:#95a5a6;">백분위</span> <span style="color:#d35400; font-weight:900;">${tam2PctResult.rank}/${tam2PctResult.count}명</span>
        </span>
    </div>
</div>
                </div>
                </div>

            <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:15px; ${window.__currentViewMode==='table' ? 'display:none;' : ''}">
                ${tglBtn('topTotal', '전체 상위 30%')}
                ${tglBtn('topChoice', '선택 상위 30%')}
                ${tglBtn('topHS', 'HS반 30%')}
                ${tglBtn('topGreen', '그린 30%')}
                ${tglBtn('topBlue', '블루 30%')}
                ${tglBtn('topMed', '서/의치대 30%')}
                ${tglBtn('topSKY', '연고대 30%')}
                ${tglBtn('topClass', '우리 반 30%')}
                <button onclick="window.__toggleExternal()" title="전체 · 선택 · 반 등수와 30% 선에 외부생을 넣을지" style="margin-left:auto; border:1px solid ${window.__includeExternal ? '#e67e22' : '#dee2e6'}; padding:5px 12px; border-radius:20px; cursor:pointer; font-size:11px; font-weight:bold; background:${window.__includeExternal ? '#e67e22' : '#fff'}; color:${window.__includeExternal ? '#fff' : '#7f8c8d'};">${window.__includeExternal ? '✅' : '⬜'} 외부생 포함</button>
            </div>

            <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:15px; ${window.__currentViewMode==='table' ? 'display:none;' : ''}">
                ${subjBtn('kor', kLabel, '#3498db')}
                ${subjBtn('math', mLabel, '#e74c3c')}
                ${subjBtn('tam1', t1Label, '#27ae60')}
                ${subjBtn('tam2', t2Label, '#f39c12')}
                ${subjBtn('eng', '영어', '#9b59b6')}
            </div>

            <div id="grade-display-area" style="min-height:350px;"></div>
        </div>
    `;

    setTimeout(() => {
        window.__renderGradeDisplay();
    }, 50);
};

// 시험 타입 토글 함수
window.__toggleExamType = function(type) {
    window.__examTypeToggles[type] = !window.__examTypeToggles[type];
    window.__renderGradeTrendUI();
};

// 30% 컷 라인 토글 함수
window.__toggleCutoff = function(key) {
    window.__toggles[key] = !window.__toggles[key];
    window.__renderGradeTrendUI();
};

// 과목 토글 함수
window.__toggleSubject = function(subjId) {
    window.__subjectToggles[subjId] = !window.__subjectToggles[subjId];
    window.__renderGradeTrendUI();
};

window.__renderGradeDisplay = function() {
    const area = document.getElementById('grade-display-area');

    // 1. 선택된 시험 종류(더프, 오메가 등)만 필터링
    const scores = window.__currentStudentScores.filter(s => {
        const type = getExamType(s.exam_label);
        return window.__examTypeToggles[type] === true;
    });

    if (scores.length === 0) {
        area.innerHTML = '<div style="text-align:center; padding:100px 0; color:#bdc3c7; font-weight:bold; background:#f8f9fa; border-radius:8px;">위쪽에서 분석할 시험(더프, 오메가 등)을 먼저 선택해주세요.</div>';
        return;
    }

    const mode = window.__currentGradeMode;
    const view = window.__currentViewMode;
    const toggles = window.__toggles;

    const getVal = (s, subj) => {
        if (subj === 'eng' && mode === 'pct') return s.eng_grade ? Number(s.eng_grade) : null;
        if (mode === 'pct') return s[`${subj}_exp_pct`] ? Number(s[`${subj}_exp_pct`]) : null;
        return s[`${subj}_raw_total`] !== undefined ? (s[`${subj}_raw_total`] ? Number(s[`${subj}_raw_total`]) : null) : (s[`${subj}_raw`] ? Number(s[`${subj}_raw`]) : null);
    };

    // 💡 [수정] getTop30 -> getTopN 으로 변경하고 사용자가 입력한 % 반영
    const getTopN = (examLabel, subj, valKey, filterMode, myScore) => {
        let pool = window.__examPool(examLabel); // 💡 외부생은 [외부생 포함]일 때만
        if (filterMode === 'topClass') {
            // 💡 [우리 반] 그 시험에서 이 학생의 반 (HS는 하나로). 전교1등은 인원이 적어 선을 그리지 않음
            const myG = window.__normGroup(myScore && myScore.class_group);
            if (!myG || myG === '전교1등' || myG === '외부생') return null;
            pool = pool.filter(s => window.__normGroup(s.class_group) === myG);
        }
        else if (filterMode === 'topHS') pool = pool.filter(s => window.__normGroup(s.class_group) === 'HS');
        else if (filterMode === 'topGreen') pool = pool.filter(s => s.class_group && s.class_group.includes('그린'));
        else if (filterMode === 'topBlue') pool = pool.filter(s => s.class_group && s.class_group.includes('블루'));
        else if (filterMode === 'topMed') pool = pool.filter(s => s.class_group && (s.class_group.includes('의치') || s.class_group.includes('서/')));
        else if (filterMode === 'topSKY') pool = pool.filter(s => s.class_group && s.class_group.includes('연고'));

        let vals = [];
        if (subj === 'kor' || subj === 'math') {
            if (filterMode === 'topChoice') {
                const choiceKey = subj === 'kor' ? 'kor_choice' : 'math_choice';
                const myChoice = myScore[choiceKey];
                if (!myChoice) return null;
                pool = pool.filter(s => window.__sameSubj(s[choiceKey], myChoice));
            }
            vals = pool.map(s => Number(s[valKey]) || 0);
        } else if (subj === 'tam1' || subj === 'tam2') {
            const myTamName = subj === 'tam1' ? myScore.tam1_name : myScore.tam2_name;
            if (!myTamName) return null;
            const suffix = valKey.replace(subj, "");
            pool.forEach(s => {
                if (window.__sameSubj(s.tam1_name, myTamName)) vals.push(Number(s["tam1" + suffix]) || 0);
                if (window.__sameSubj(s.tam2_name, myTamName)) vals.push(Number(s["tam2" + suffix]) || 0);
            });
        } else if (subj === 'eng') {
            vals = pool.map(s => Number(s[valKey]) || 0);
        }

        if (subj === 'eng' && valKey === 'eng_grade') vals = vals.filter(v => v > 0).sort((a, b) => a - b);
        else vals = vals.filter(v => v > 0).sort((a, b) => b - a);

        if (vals.length === 0) return null;

        // 💡 핵심 교정 부분: 0.3 이었던 부분을 동적으로 계산
        let ratio = window.__cutoffPercent / 100;
        // 💡 [버그 수정] 10명 중 30%면 3등 점수가 기준 (예전엔 4등 점수라 선이 한 칸 낮았음)
        let idx = Math.ceil(vals.length * ratio) - 1;
        if (idx < 0) idx = 0;
        if (idx >= vals.length) idx = vals.length - 1;
        return vals[idx];
    };

    if (view === 'graph') {
        area.innerHTML = '<canvas id="gradeChart"></canvas>';
        const ctx = document.getElementById('gradeChart').getContext('2d');
        const labels = scores.map(s => s.exam_label);
        const datasets = [];
        const colors = { kor:'#3498db', math:'#e74c3c', tam1:'#27ae60', tam2:'#f39c12', eng:'#9b59b6' };

        const subjs = [{id:'kor', name:'국어'}, {id:'math', name:'수학'}, {id:'tam1', name:'탐구1'}, {id:'tam2', name:'탐구2'}, {id:'eng', name:'영어'}];
        const rPt = scores.length === 1 ? 5 : 0;

        subjs.forEach(sbj => {
            if (!window.__subjectToggles[sbj.id]) return;

            let valKey = (sbj.id === 'eng') ? (mode === 'pct' ? 'eng_grade' : 'eng_raw') : (mode === 'pct' ? `${sbj.id}_exp_pct` : (sbj.id.startsWith('tam') ? `${sbj.id}_raw` : `${sbj.id}_raw_total`));
            const yAxisID = (sbj.id === 'eng' && mode === 'pct') ? 'yGrade' : 'y';

            // 학생 본인 성적 (실선)
            datasets.push({
                label: sbj.name,
                data: scores.map(s => getVal(s, sbj.id)),
                borderColor: colors[sbj.id],
                backgroundColor: colors[sbj.id],
                tension: 0.1,
                borderWidth: 3,
                pointRadius: 4,
                fill: false,
                yAxisID: yAxisID
            });

            // 💡 [핵심 교정] "if (sbj.id !== 'eng')" 차단막 삭제! 이제 영어도 30% 선을 그립니다.
            const addLine = (key, label, dashPattern, color) => {
                if (window.__toggles[key]) {
                    datasets.push({
                        label: `${sbj.name} (${label})`,
                        // 💡 여기서 getTop30 -> getTopN 으로 변경
                        data: scores.map(s => getTopN(s.exam_label, sbj.id, valKey, key, s)),
                        borderColor: color || colors[sbj.id],
                        borderDash: dashPattern,
                        borderWidth: 1.5,
                        pointRadius: rPt,
                        pointStyle: 'rect',
                        fill: false,
                        yAxisID: yAxisID
                    });
                }
            };

            const pct = window.__cutoffPercent; // 현재 설정된 퍼센트
            addLine('topTotal', `전체상위${pct}%`, [5, 5], colors[sbj.id]);
            addLine('topChoice', `선택상위${pct}%`, [3, 3], '#9b59b6');
            addLine('topClass', `우리반${pct}%`, [2, 2], '#1abc9c');
            addLine('topHS', `HS반${pct}%`, [4, 2], '#e67e22');
            addLine('topGreen', `그린${pct}%`, [4, 2], '#2ecc71');
            addLine('topBlue', `블루${pct}%`, [4, 2], '#3498db');
            addLine('topMed', `서/의치대${pct}%`, [4, 2], '#c0392b');
            addLine('topSKY', `연고대${pct}%`, [4, 2], '#2980b9');
        });

        Chart.defaults.color = '#7f8c8d';
        const chartScales = {
            x: { grid: { display: false } },
            y: { type: 'linear', display: true, position: 'left', beginAtZero: true, max: 100, grid: { color: '#ecf0f1' }, title: { display: true, text: mode === 'pct' ? '백분위' : '원점수' } }
        };

        if (window.__subjectToggles['eng'] && mode === 'pct') {
            chartScales.yGrade = {
                type: 'linear', display: true, position: 'right', reverse: true, min: 1, max: 9,
                ticks: { stepSize: 1, callback: function(value) { return value + '등급'; } },
                grid: { drawOnChartArea: false }
            };
        }

        if (window.__gradeChartInstance) {
            window.__gradeChartInstance.destroy();
        }

        window.__gradeChartInstance = new Chart(ctx, {
            type: 'line',
            data: { labels, datasets },
            options: {
                responsive: true, maintainAspectRatio: false, scales: chartScales,
                plugins: {
                    legend: { display: false },
                    tooltip: {
                        mode: 'index', intersect: false,
                        callbacks: {
                            label: function(context) {
                                let label = context.dataset.label || '';
                                if (label) label += ': ';
                                if (context.parsed.y !== null) {
                                    label += context.parsed.y;
                                    if (context.dataset.yAxisID === 'yGrade') label += '등급';
                                    else label += (mode === 'pct' ? '%' : '점');
                                }
                                return label;
                            }
                        }
                    }
                }
            }
        });
        } else {
        const v = (val) => (val === null || val === undefined || val === "" || val === "0" || val === 0) ? '-' : val;

        const latestScore = scores[scores.length - 1] || {};

        // 💡 [도우미] 과목명 깔끔하게 줄이기
        const stdName = (n) => {
            if (!n || n === '-' || n === 'null') return '-';
            let str = String(n).trim();
            str = str.replace(/언어와\s*매체|언매/, '언매').replace(/화법과\s*작문|화작/, '화작')
                     .replace(/확률과\s*통계|확통/, '확통').replace(/미적분|미적/, '미적').replace(/기하/, '기하')
                     .replace(/생활과윤리|생윤/, '생윤').replace(/사회문화|사문/, '사문')
                     .replace(/한국지리|한지/, '한지').replace(/세계지리|세지/, '세지')
                     .replace(/동아시아사|동사|동아/, '동사').replace(/정치와법|정법/, '정법').replace(/윤리와사상|윤사/, '윤사')
                     .replace(/물리학1|물리1|물1|물리학I/, '물1').replace(/화학1|화1|화학I/, '화1')
                     .replace(/생명과학1|생명1|생물1|생1|생명과학I/, '생1').replace(/생명과학2|생명2|생물2|생2/, '생2').replace(/지구과학1|지구1|지학1|지1|지구과학I/, '지1').replace(/지구과학2|지구2|지학2|지2/, '지2');
            return str;
        };

        // 헤더용 과목명 생성
        const kTitle = latestScore.kor_choice ? `국어(${stdName(latestScore.kor_choice)})` : '국어';
        const mTitle = latestScore.math_choice ? `수학(${stdName(latestScore.math_choice)})` : '수학';
        const t1Title = latestScore.tam1_name ? `탐구1(${stdName(latestScore.tam1_name)})` : '탐구1';
        const t2Title = latestScore.tam2_name ? `탐구2(${stdName(latestScore.tam2_name)})` : '탐구2';

        let h = `
        <div style="overflow-x:auto; border-radius:8px; border:1px solid #dee2e6; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
            <style>
                /* 💡 열이 늘어났으므로 가로 스크롤이 예쁘게 생기도록 min-width를 1500px로 확장 */
                .grade-trend-table { width:100%; border-collapse:collapse; text-align:center; font-size:13px; color:#2c3e50; min-width:1500px; background:#fff; }
                .grade-trend-table th, .grade-trend-table td { border:1px solid #ecf0f1; padding:10px 4px; }
                .grade-trend-table thead th { border-bottom:2px solid #dee2e6; }
                .grade-trend-table tbody tr:hover { background:#fbfbfc; }
                .grade-trend-table .g-kor { background:rgba(52, 152, 219, 0.03); }
                .grade-trend-table .g-math { background:rgba(231, 76, 60, 0.03); }
                .grade-trend-table .g-eng { background:rgba(155, 89, 182, 0.03); }
                .grade-trend-table .g-hist { background:rgba(142, 68, 173, 0.03); }
                .grade-trend-table .g-tam1 { background:rgba(39, 174, 96, 0.03); }
                .grade-trend-table .g-tam2 { background:rgba(243, 156, 18, 0.03); }
                .grade-trend-table .g-total { background:rgba(44, 62, 80, 0.03); } /* 💡 총점 영역 배경색 */
            </style>
            <table class="grade-trend-table">
                <thead>
                    <tr style="background:#f8f9fa;">
                        <th rowspan="2" style="font-weight:bold; color:#34495e; padding:12px; width:75px;">시험구분</th>
                        <th colspan="7" style="color:#2980b9;">${kTitle}</th>
                        <th colspan="7" style="color:#c0392b;">${mTitle}</th>
                        <th colspan="2" style="color:#8e44ad;">영어</th>
                        <th colspan="2" style="color:#7f8c8d;">한국사</th>
                        <th colspan="5" style="color:#27ae60;">${t1Title}</th>
                        <th colspan="5" style="color:#d35400;">${t2Title}</th>
                        <th colspan="2" style="color:#2c3e50;">총점(국수탐)</th> </tr>
                    <tr style="font-size:11px; color:#7f8c8d; background:#fff;">
                        <th>선택과목</th><th>공통</th><th>선택</th><th>원점</th><th>표점</th><th>백분위</th><th>등급</th>
                        <th>선택과목</th><th>공통</th><th>선택</th><th>원점</th><th>표점</th><th>백분위</th><th>등급</th>
                        <th>원점</th><th>등급</th>
                        <th>원점</th><th>등급</th>
                        <th>과목</th><th>원점</th><th>표점</th><th>백분위</th><th>등급</th>
                        <th>과목</th><th>원점</th><th>표점</th><th>백분위</th><th>등급</th>
                        <th>표점합</th><th>백분위</th> </tr>
                </thead>
                <tbody>
        `;

        // 💡 하단 평균 계산을 위해 총점 데이터를 수집하는 배열
        let validStdSums = [];
        let validPctSums = [];

        // 💡 ▲▼: 바로 위 줄(= 그래프에서 바로 앞 점)과 비교. 백분위/원점수 버튼을 따라감
        const dOn = window.__trendDeltaOn;
        const isPctMode = window.__currentGradeMode !== 'raw';
        const dl = (cur, prev, lower) => {
            if (!dOn || !prev) return '';
            const html = window.__deltaHtml(cur, prev, lower);
            return html.includes('▲') || html.includes('▼') || html.includes('±') ? `<div style="font-size:10px; line-height:1.1; margin-top:2px;">${html}</div>` : '';
        };
        const tamDl = (s, prev, n, key) => (prev && window.__sameSubj(s[`tam${n}_name`], prev[`tam${n}_name`]))
            ? dl(s[key], prev[key])
            : (dOn && prev ? '<div style="font-size:10px; color:#bdc3c7; margin-top:2px;">과목 바뀜</div>' : '');
        const sumStd = (x) => x ? (Number(x.kor_exp_std)||0) + (Number(x.math_exp_std)||0) + (Number(x.tam1_exp_std)||0) + (Number(x.tam2_exp_std)||0) : 0;

        scores.forEach((s, idx) => {
            const pv = idx > 0 ? scores[idx - 1] : null;
            // 💡 [총점 계산 로직]
            const korStd = Number(s.kor_exp_std) || 0;
            const mathStd = Number(s.math_exp_std) || 0;
            const tam1Std = Number(s.tam1_exp_std) || 0;
            const tam2Std = Number(s.tam2_exp_std) || 0;
            const totalStd = korStd + mathStd + tam1Std + tam2Std;

            const korPct = Number(s.kor_exp_pct) || 0;
            const mathPct = Number(s.math_exp_pct) || 0;
            const tam1Pct = Number(s.tam1_exp_pct) || 0;
            const tam2Pct = Number(s.tam2_exp_pct) || 0;
            const totalPct = korPct + mathPct + ((tam1Pct + tam2Pct) / 2); // 💡 탐구 평균 반영

            if (totalStd > 0) validStdSums.push(totalStd);
            if (totalPct > 0) validPctSums.push(totalPct);

            const displayTotalStd = totalStd > 0 ? totalStd : '-';
            const displayTotalPct = totalPct > 0 ? (totalPct % 1 === 0 ? totalPct : totalPct.toFixed(1)) : '-';

            h += `
            <tr>
                <td style="font-weight:bold; color:#2c3e50;">${s.exam_label}</td>

                <td class="g-kor" style="font-size:12px; font-weight:bold;">${stdName(s.kor_choice)}</td>
                <td class="g-kor" style="color:#7f8c8d;">${v(s.kor_raw_common)}</td><td class="g-kor" style="color:#7f8c8d;">${v(s.kor_raw_choice)}</td>
                <td class="g-kor">${v(s.kor_raw_total)}${isPctMode ? '' : dl(s.kor_raw_total, pv && pv.kor_raw_total)}</td><td class="g-kor">${v(s.kor_exp_std)}</td><td class="g-kor">${v(s.kor_exp_pct)}${isPctMode ? dl(s.kor_exp_pct, pv && pv.kor_exp_pct) : ''}</td><td class="g-kor"><b>${v(s.kor_exp_grade)}</b></td>

                <td class="g-math" style="font-size:12px; font-weight:bold;">${stdName(s.math_choice)}</td>
                <td class="g-math" style="color:#7f8c8d;">${v(s.math_raw_common)}</td><td class="g-math" style="color:#7f8c8d;">${v(s.math_raw_choice)}</td>
                <td class="g-math">${v(s.math_raw_total)}${isPctMode ? '' : dl(s.math_raw_total, pv && pv.math_raw_total)}</td><td class="g-math">${v(s.math_exp_std)}</td><td class="g-math">${v(s.math_exp_pct)}${isPctMode ? dl(s.math_exp_pct, pv && pv.math_exp_pct) : ''}</td><td class="g-math"><b>${v(s.math_exp_grade)}</b></td>

                <td class="g-eng">${v(s.eng_raw)}${isPctMode ? '' : dl(s.eng_raw, pv && pv.eng_raw)}</td><td class="g-eng"><b>${v(s.eng_grade)}</b>${isPctMode ? dl(s.eng_grade, pv && pv.eng_grade, true) : ''}</td>
                <td class="g-hist">${v(s.extra_raw)}${isPctMode ? '' : dl(s.extra_raw, pv && pv.extra_raw)}</td><td class="g-hist"><b>${v(s.extra_grade)}</b>${isPctMode ? dl(s.extra_grade, pv && pv.extra_grade, true) : ''}</td>

                <td class="g-tam1" style="font-size:12px; font-weight:bold;">${stdName(s.tam1_name)}</td><td class="g-tam1">${v(s.tam1_raw)}${isPctMode ? '' : tamDl(s, pv, 1, 'tam1_raw')}</td><td class="g-tam1">${v(s.tam1_exp_std)}</td><td class="g-tam1">${v(s.tam1_exp_pct)}${isPctMode ? tamDl(s, pv, 1, 'tam1_exp_pct') : ''}</td><td class="g-tam1"><b>${v(s.tam1_exp_grade)}</b></td>

                <td class="g-tam2" style="font-size:12px; font-weight:bold;">${stdName(s.tam2_name)}</td><td class="g-tam2">${v(s.tam2_raw)}${isPctMode ? '' : tamDl(s, pv, 2, 'tam2_raw')}</td><td class="g-tam2">${v(s.tam2_exp_std)}</td><td class="g-tam2">${v(s.tam2_exp_pct)}${isPctMode ? tamDl(s, pv, 2, 'tam2_exp_pct') : ''}</td><td class="g-tam2"><b>${v(s.tam2_exp_grade)}</b></td>

                <td class="g-total" style="font-weight:900; color:#2c3e50;">${displayTotalStd}${isPctMode ? '' : dl(totalStd, sumStd(pv))}</td>
                <td class="g-total" style="font-weight:900; color:#3498db;">${displayTotalPct}${isPctMode ? dl(totalPct, pv && window.__pctSumOf(pv)) : ''}</td>
            </tr>`;
        });

        if (scores.length > 1) {
            const calcAvg = (key, choiceKey, latestChoice) => {
                const validScores = scores.filter(s => {
                    if (choiceKey && latestChoice) {
                        return stdName(s[choiceKey]) === stdName(latestChoice);
                    }
                    return true;
                }).map(s => Number(s[key])).filter(val => !isNaN(val) && val > 0);

                if (validScores.length === 0) return '-';
                return (validScores.reduce((acc, curr) => acc + curr, 0) / validScores.length).toFixed(1);
            };

            const calcHistGradeAvg = () => {
                const validScores = scores.map(s => Number(s.extra_grade)).filter(val => !isNaN(val) && val > 0);
                if (validScores.length === 0) return '-';
                return (validScores.reduce((acc, curr) => acc + curr, 0) / validScores.length).toFixed(1);
            };

            // 💡 추가: 총점(표점, 백분위) 평균 계산
            const avgTotalStd = validStdSums.length > 0 ? (validStdSums.reduce((a, b) => a + b, 0) / validStdSums.length).toFixed(1) : '-';
            const avgTotalPct = validPctSums.length > 0 ? (validPctSums.reduce((a, b) => a + b, 0) / validPctSums.length).toFixed(1) : '-';

            h += `
            <tr style="background:#e8f4f8; font-weight:bold; border-top: 2px solid #bdc3c7;">
                <td style="color:#2980b9; font-weight:900;">선택 평균 (${scores.length}회)</td>

                <td class="g-kor" style="color:#bdc3c7;">-</td>
                <td class="g-kor" style="color:#7f8c8d;">${calcAvg('kor_raw_common', 'kor_choice', latestScore.kor_choice)}</td>
                <td class="g-kor" style="color:#7f8c8d;">${calcAvg('kor_raw_choice', 'kor_choice', latestScore.kor_choice)}</td>
                <td class="g-kor">${calcAvg('kor_raw_total', 'kor_choice', latestScore.kor_choice)}</td>
                <td class="g-kor">${calcAvg('kor_exp_std', 'kor_choice', latestScore.kor_choice)}</td>
                <td class="g-kor">${calcAvg('kor_exp_pct', 'kor_choice', latestScore.kor_choice)}</td>
                <td class="g-kor" style="color:#2980b9;">${calcAvg('kor_exp_grade', 'kor_choice', latestScore.kor_choice)}</td>

                <td class="g-math" style="color:#bdc3c7;">-</td>
                <td class="g-math" style="color:#7f8c8d;">${calcAvg('math_raw_common', 'math_choice', latestScore.math_choice)}</td>
                <td class="g-math" style="color:#7f8c8d;">${calcAvg('math_raw_choice', 'math_choice', latestScore.math_choice)}</td>
                <td class="g-math">${calcAvg('math_raw_total', 'math_choice', latestScore.math_choice)}</td>
                <td class="g-math">${calcAvg('math_exp_std', 'math_choice', latestScore.math_choice)}</td>
                <td class="g-math">${calcAvg('math_exp_pct', 'math_choice', latestScore.math_choice)}</td>
                <td class="g-math" style="color:#c0392b;">${calcAvg('math_exp_grade', 'math_choice', latestScore.math_choice)}</td>

                <td class="g-eng">${calcAvg('eng_raw')}</td><td class="g-eng" style="color:#8e44ad;">${calcAvg('eng_grade')}</td>
                <td class="g-hist">${calcAvg('extra_raw')}</td><td class="g-hist" style="color:#7f8c8d;">${calcHistGradeAvg()}</td>

                <td class="g-tam1" style="color:#bdc3c7;">-</td>
                <td class="g-tam1">${calcAvg('tam1_raw', 'tam1_name', latestScore.tam1_name)}</td>
                <td class="g-tam1">${calcAvg('tam1_exp_std', 'tam1_name', latestScore.tam1_name)}</td>
                <td class="g-tam1">${calcAvg('tam1_exp_pct', 'tam1_name', latestScore.tam1_name)}</td>
                <td class="g-tam1" style="color:#27ae60;">${calcAvg('tam1_exp_grade', 'tam1_name', latestScore.tam1_name)}</td>

                <td class="g-tam2" style="color:#bdc3c7;">-</td>
                <td class="g-tam2">${calcAvg('tam2_raw', 'tam2_name', latestScore.tam2_name)}</td>
                <td class="g-tam2">${calcAvg('tam2_exp_std', 'tam2_name', latestScore.tam2_name)}</td>
                <td class="g-tam2">${calcAvg('tam2_exp_pct', 'tam2_name', latestScore.tam2_name)}</td>
                <td class="g-tam2" style="color:#d35400;">${calcAvg('tam2_exp_grade', 'tam2_name', latestScore.tam2_name)}</td>

                <td class="g-total" style="font-weight:900; color:#2c3e50;">${avgTotalStd}</td>
                <td class="g-total" style="font-weight:900; color:#3498db;">${avgTotalPct}</td>
            </tr>`;
        }

        h += '</tbody></table></div>';
        area.innerHTML = h;
    }
};
window.__trendDeltaOn = true; // 💡 성적 추이 표 ▲▼ (기본 켜짐)
window.__toggleTrendDelta = function() { window.__trendDeltaOn = !window.__trendDeltaOn; window.__renderGradeTrendUI(); };
window.__switchGView = function(v) { window.__currentViewMode = v; window.__renderGradeTrendUI(); };
window.__switchGMode = function(m) { window.__currentGradeMode = m; window.__renderGradeTrendUI(); };

// =========================================================
// 💡 5. 상세 모달창 (주차별 타임테이블 등)
// =========================================================
window.__openDetailModal = async function(type, studentId, studentName) {
    let modalOverlay = document.getElementById('custom-detail-modal');
    if (!modalOverlay) {
        modalOverlay = document.createElement('div');
        modalOverlay.id = 'custom-detail-modal';
        modalOverlay.style.position = 'fixed'; modalOverlay.style.top = '0'; modalOverlay.style.left = '0'; modalOverlay.style.width = '100%'; modalOverlay.style.height = '100%'; modalOverlay.style.backgroundColor = 'rgba(0,0,0,0.6)'; modalOverlay.style.zIndex = '9999'; modalOverlay.style.display = 'flex'; modalOverlay.style.justifyContent = 'center'; modalOverlay.style.alignItems = 'center';
        modalOverlay.addEventListener('click', function(e) { if (e.target === modalOverlay) { modalOverlay.style.display = 'none'; document.body.style.overflow = ''; } });
        document.body.appendChild(modalOverlay);
    }
    modalOverlay.style.display = 'flex'; document.body.style.overflow = 'hidden';

    const titleMap = { 'attendance': '📅 출결 주차별 상세 내역', 'move': '🚶 이동 전체 내역', 'sleep': '💤 취침 전체 내역', 'eduscore': '🚨 교육점수 전체 내역' };
    modalOverlay.innerHTML = `<div style="background:#fff; width:98%; max-width:1000px; max-height:85vh; border-radius:12px; padding:25px; box-shadow:0 10px 30px rgba(0,0,0,0.2); display:flex; flex-direction:column;"><div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px solid #eee; padding-bottom:15px; margin-bottom:15px;"><h3 style="margin:0; color:#2c3e50;">${titleMap[type]} - ${studentName}</h3><button onclick="document.getElementById('custom-detail-modal').style.display='none'; document.body.style.overflow='';" style="background:none; border:none; font-size:20px; cursor:pointer; color:#7f8c8d; padding:0;">✖</button></div><div id="modal-content-area" style="flex:1; overflow-y:auto; padding-right:10px;"><div style="text-align:center; padding:50px; color:#7f8c8d;">⏳ 데이터를 불러오는 중입니다...</div></div></div>`;

    const contentArea = document.getElementById('modal-content-area');
    try {
        let contentHtml = '';
        if (type === 'attendance') {
            const [resAtt, resMove, resSurvey, resEdu] = await Promise.all([
                window.__fetchAllAttendance(studentId), // 👈 1000개 무제한 함수로 교체
                window.__fetchStudentRows('move_log', studentId),
                window.__fetchStudentRows('survey_log', studentId),
                window.__fetchStudentRows('edu_score_log', studentId)
            ]);
            const data = resAtt.data || []; const moveData = resMove.data || []; const surveyData = resSurvey.data || []; const eduData = resEdu.data || [];
            if (!data || data.length === 0) { contentArea.innerHTML = '<div style="text-align:center; padding:30px; color:#7f8c8d;">기록이 없습니다.</div>'; return; }

            const now = new Date(); const todayIso = new Date(now.getTime() - (now.getTimezoneOffset() * 60000)).toISOString().split('T')[0]; const currentP = parseInt(getCurrentPeriod(), 10) || 0;
            const schedMap = {};
            surveyData.forEach(sv => {
                const dStr = sv.survey_date; let reason = sv.reason ? sv.reason.split('(')[0].trim() : ''; const timeType = sv.arrival_time_type || ""; let startP = 0, endP = 0;
                if (timeType.includes("결석")) { startP = 1; endP = 8; } else if (timeType.includes("오전")) { startP = 1; endP = 3; } else if (timeType.includes("오후")) { startP = 1; endP = 6; } else if (timeType.includes("야간") || timeType.includes("저녁")) { startP = 1; endP = 7; }
                if (startP > 0) { if (!schedMap[dStr]) schedMap[dStr] = {}; for(let p=startP; p<=endP; p++) schedMap[dStr][p] = `[설문] ${reason}`; }
            });
            const getPeriodFromTime = (timeStr) => { if (!timeStr) return 0; const [h, m] = timeStr.split(':').map(Number); const t = h * 60 + m; if (t < 8*60+30) return 1; if (t < 10*60+10) return 2; if (t < 12*60+10) return 3; if (t < 14*60+30) return 4; if (t < 15*60+50) return 5; if (t < 17*60+30) return 6; if (t < 20*60+10) return 7; return 8; };
            const processedModalMoveData = window.__processMoveLogs(moveData);
processedModalMoveData.forEach(mv => {
    if (mv.reason === "화장실/정수기") return;

    const dStr = mv.target_date; // 🌟 move_date 대신 target_date 사용
                let rp = parseInt(mv.return_period, 10) || 0;
                if (mv.return_period === "복귀안함") rp = 8;
                const sp = getPeriodFromTime(mv.target_time);

                // 💡 [방어막 2] 상담이거나, 복귀 교시에 날짜(-)가 잘못 입력된 경우 무조건 시작 교시 1칸으로 고정!
                if (mv.reason.includes("상담") || String(mv.return_period).includes("-")) {
                    rp = sp;
                }

                if (rp > 8) rp = 8; // 2026교시 방어막

                if (!schedMap[dStr]) schedMap[dStr] = {};
                if (rp > 0) {
                    const start = sp > 0 ? sp : rp;
                    for(let p=start; p<=rp; p++) schedMap[dStr][p] = schedMap[dStr][p] ? schedMap[dStr][p] + ` / ${mv.reason}` : mv.reason;
                } else {
                    const targetP = sp > 0 ? sp : 1;
                    schedMap[dStr][targetP] = schedMap[dStr][targetP] ? schedMap[dStr][targetP] + ` / ${mv.reason}` : mv.reason;
                }
            });

            eduData.forEach(ed => { if (ed.reason.includes('지각')) { const dStr = ed.score_date; const sp = getPeriodFromTime(ed.score_time) || 1; if (!schedMap[dStr]) schedMap[dStr] = {}; schedMap[dStr][sp] = schedMap[dStr][sp] ? schedMap[dStr][sp] + ` / ${ed.reason}` : ed.reason; } });

            const weekMap = {};
            const getMonday = (dStr) => { const d = new Date(dStr); const day = d.getDay() || 7; d.setDate(d.getDate() - day + 1); return d.toISOString().split('T')[0]; };

            // 1. 기존 출결 데이터(DB의 memo 포함)로 주차별 달력 기초 데이터 생성
            data.forEach(row => {
                const mon = getMonday(row.attendance_date);
                if (!weekMap[mon]) weekMap[mon] = {};
                if (!weekMap[mon][row.attendance_date]) weekMap[mon][row.attendance_date] = {};
                // DB의 memo 컬럼에 든 '국어과외', '러셀수학' 등의 데이터를 가져옵니다.
                weekMap[mon][row.attendance_date][row.period] = { status: row.status_code, memo: row.memo };
            });

            // 2. 이동/설문 데이터(상담, 병원 등)를 달력에 추가 병합
            Object.keys(schedMap).forEach(dStr => {
                const mon = getMonday(dStr);
                if (!weekMap[mon]) weekMap[mon] = {};
                if (!weekMap[mon][dStr]) weekMap[mon][dStr] = {};
            });

            const weeks = Object.keys(weekMap).sort().reverse();

            // 현재 주차를 기본으로 보여주기 위한 설정
            const currentMon = getMonday(todayIso);
            let activeWeek = weeks.includes(currentMon) ? currentMon : (weeks[0] || currentMon);

            contentHtml += `<div style="margin-bottom:15px;"><select id="week-selector" onchange="document.querySelectorAll('.week-table-container').forEach(el => el.style.display='none'); document.getElementById('week-'+this.value).style.display='block';" style="padding:8px 12px; border-radius:6px; border:1px solid #bdc3c7; background:#f8f9fa; font-size:14px; cursor:pointer; color:#2c3e50; font-weight:bold;">`;
            const formatDateShort = (dStr) => { const d = new Date(dStr); const days = ['일','월','화','수','목','금','토']; return `${d.getMonth()+1}/${d.getDate()}(${days[d.getDay()]})`; };

            weeks.forEach((mon) => {
                const endDay = new Date(mon); endDay.setDate(endDay.getDate() + 6);
                let label = `${formatDateShort(mon)} 주차`;
                if (mon === currentMon) label = `▶ 이번 주 (${formatDateShort(mon)} ~ ${formatDateShort(endDay.toISOString().split('T')[0])})`;
                else if (mon > currentMon) label = `🗓️ 예정 스케줄 (${formatDateShort(mon)} ~ )`;

                const isSelected = (mon === activeWeek) ? 'selected' : '';
                contentHtml += `<option value="${mon}" ${isSelected}>${label}</option>`;
            });

            contentHtml += `</select></div><style>.att-table { width:100%; border-collapse:collapse; text-align:center; font-size:12px; color:#2c3e50; min-width:800px; } .att-table th, .att-table td { border:1px solid #dfe6e9; padding:8px 2px; } .att-table th { background:#f1f2f6; font-weight:bold; } .st-1 { background:#e8f8f5; color:#27ae60; font-weight:bold; border-radius:3px; padding:2px 0; } .st-2 { background:#fef9e7; color:#f39c12; font-weight:bold; border-radius:3px; padding:2px 0; } .st-3 { background:#fadedb; color:#e74c3c; font-weight:bold; border-radius:3px; padding:2px 0; } .st-memo { font-size:11px; color:#7f8c8d; max-width:110px; word-break:keep-all; font-weight:bold; }</style>`;

            weeks.forEach((mon) => {
                const displayStyle = (mon === activeWeek) ? 'block' : 'none';
                contentHtml += `<div id="week-${mon}" class="week-table-container" style="display:${displayStyle}; overflow-x:auto;"><table class="att-table"><thead><tr><th rowspan="2" style="width:40px;">교시</th>`;
                const weekDates = []; for(let i=0; i<7; i++) { const d = new Date(mon); d.setDate(d.getDate() + i); const dStr = d.toISOString().split('T')[0]; weekDates.push(dStr); const dateColor = i === 6 ? '#e74c3c' : '#2c3e50'; contentHtml += `<th colspan="2" style="color:${dateColor}">${formatDateShort(dStr)}</th>`; }
                contentHtml += `</tr><tr>`; for(let i=0; i<7; i++) { contentHtml += `<th>스케줄</th><th>출/결</th>`; } contentHtml += `</tr></thead><tbody>`;

                for(let p=1; p<=8; p++) {
                    contentHtml += `<tr><td style="background:#fcfcfc; font-weight:bold;">${p}교시</td>`;
                    weekDates.forEach(dateStr => {
                        const isFuture = dateStr > todayIso || (dateStr === todayIso && p > currentP);
const cellData = (weekMap[mon][dateStr] && weekMap[mon][dateStr][p]) ? weekMap[mon][dateStr][p] : null;
const baseMemo = cellData && cellData.memo && cellData.memo !== '-' ? cellData.memo.trim() : '';
const extraMemo = schedMap[dateStr]?.[p] || '';

let memoParts = [];
if (baseMemo) memoParts.push(baseMemo); // 1순위: 기본 출결 메모

if (extraMemo) {
    const isAbsent = cellData && cellData.status === '3';
    let extraArr = extraMemo.split(' / ');
    let filteredExtra = [];

    extraArr.forEach(part => {
        if (part.includes('[설문]')) {
            // 설문 기록은 기존처럼 결석일 때만 표시
            if (isAbsent) filteredExtra.push(part);
        } else if (part.includes('지각')) {
            // 지각 기록은 항상 표시
            filteredExtra.push(part);
        } else {
            // 💡 이동 기록 (내부 학원/보충, 상담 등)은 결석 여부와 상관없이 무조건 표시!
            filteredExtra.push(part);
        }
    });

    if (filteredExtra.length > 0) {
        memoParts.push(filteredExtra.join(' / '));
    }
}

let memo = memoParts.length > 0 ? memoParts.join(' / ') : '-';
if (memo === '취소') { memo = '-'; }

                        let statusHtml = '-';
                        if (isFuture) {
                            statusHtml = '<span style="color:#bdc3c7;">-</span>';
                        } else {
                            if (!cellData) {
                                statusHtml = '<span style="color:#ccc;">미입력</span>';
                            } else {
                                const isLate = cellData.status === '2' || memo.includes('지각');
                                const isUnexcusedAbs = cellData.status === '3' && !isLate && (!memo || memo === '-');
                                if (isLate) statusHtml = `<div class="st-2">지각</div>`;
                                else if (cellData.status === '1') statusHtml = `<div class="st-1">출석</div>`;
                                else if (isUnexcusedAbs) statusHtml = `<div class="st-3">결석</div>`;
                                else if (cellData.status === '3') statusHtml = `<div style="background:#f1f2f6; color:#7f8c8d; font-weight:bold; border-radius:3px; padding:2px 0;">공결</div>`;
                                else statusHtml = cellData.status;
                            }
                        }

                        // 💡 [배지 디자인] 스케줄이 있으면 파란색 배경의 배지로 한눈에 띄게 만듭니다.
                        const memoStyle = (memo !== '-') ? 'color:#2980b9; font-weight:900; background:#ebf5fb; border-radius:4px; padding:3px 6px; display:inline-block; line-height:1.2; box-shadow:0 1px 2px rgba(0,0,0,0.05);' : 'color:#7f8c8d;';
                        contentHtml += `<td class="st-memo" style="vertical-align:middle;"><span style="${memoStyle}">${memo}</span></td><td>${statusHtml}</td>`;
                    });
                    contentHtml += `</tr>`;
                }
                contentHtml += `</tbody></table></div>`;
            });
            contentArea.innerHTML = contentHtml;
        }
        else {
            window.__modalData = { type: type, items: [] }; let tableQuery = null;
            if (type === 'move') { tableQuery = window.__fetchStudentRows('move_log', studentId); } else if (type === 'sleep') { tableQuery = window.__fetchStudentRows('sleep_log', studentId); } else if (type === 'eduscore') { tableQuery = window.__fetchStudentRows('edu_score_log', studentId); }

            const { data } = await tableQuery;
            // 💡 [변경] 교육점수일 경우 전처리 함수 통과
            window.__modalData.items = (type === 'eduscore') ? window.__processEduScores(data) : (data || []);
            contentArea.innerHTML = `<style>.period-btn { background:#f1f2f6; border:1px solid #dfe6e9; padding:6px 16px; margin-left:6px; border-radius:6px; cursor:pointer; color:#7f8c8d; font-size:13px; font-weight:bold; transition:all 0.2s; } .period-btn.active { background:#2c3e50; color:#ffffff; border-color:#2c3e50; } .period-btn:hover:not(.active) { background:#e2e6ea; } .data-table { width:100%; border-collapse:collapse; text-align:left; font-size:14px; color:#2c3e50; margin-top:10px; } .data-table th { padding:12px 10px; border-bottom:2px solid #ecf0f1; color:#7f8c8d; font-weight:normal; font-size:13px; } .data-table td { padding:12px 10px; border-bottom:1px solid #f1f2f6; } .data-table tbody tr:hover { background-color:#f8f9fa; }</style><div style="display:flex; justify-content:flex-end; align-items:center; margin-bottom:20px;"><span style="font-size:13px; color:#7f8c8d;">조회 기간:</span><button class="period-btn" id="btn-period-7" onclick="window.__renderModalTable(7)">7일</button><button class="period-btn" id="btn-period-15" onclick="window.__renderModalTable(15)">15일</button><button class="period-btn" id="btn-period-30" onclick="window.__renderModalTable(30)">30일</button></div><div id="modal-table-area"></div>`;
            window.__renderModalTable = function(days) {
                [7, 15, 30].forEach(d => { const btn = document.getElementById('btn-period-' + d); if (btn) { if (d === days) btn.classList.add('active'); else btn.classList.remove('active'); } });
                const now = new Date(); const targetDate = new Date(now); targetDate.setDate(now.getDate() - (days - 1)); const targetIso = new Date(targetDate.getTime() - (targetDate.getTimezoneOffset() * 60000)).toISOString().split('T')[0];
                const filtered = window.__modalData.items.filter(item => { const dStr = item.move_date || item.sleep_date || item.score_date; return dStr >= targetIso; });
                let tableHtml = '<table class="data-table"><thead><tr>';
                if (window.__modalData.type === 'move') { tableHtml += '<th>날짜</th><th>시간</th><th>사유</th><th>복귀교시</th></tr></thead><tbody>'; if (filtered.length === 0) tableHtml += '<tr><td colspan="4" style="text-align:center; padding:40px; color:#95a5a6;">해당 기간에 기록이 없습니다.</td></tr>'; else { filtered.forEach(d => { tableHtml += `<tr><td style="color:#7f8c8d;">${d.move_date}</td><td>${d.move_time || '-'}</td><td><b style="color:#2c3e50;">${d.reason}</b></td><td style="color:#95a5a6;">${d.return_period || '-'}</td></tr>`; }); } } else if (window.__modalData.type === 'sleep') { tableHtml += '<th>날짜</th><th>교시</th><th>기록</th><th>횟수</th></tr></thead><tbody>'; if (filtered.length === 0) tableHtml += '<tr><td colspan="4" style="text-align:center; padding:40px; color:#95a5a6;">해당 기간에 기록이 없습니다.</td></tr>'; else { filtered.forEach(d => { tableHtml += `<tr><td style="color:#7f8c8d;">${d.sleep_date}</td><td>${d.period}교시</td><td><b style="color:#2c3e50;">취침</b></td><td><b style="color:#8e44ad; background:#f4ebf7; padding:4px 8px; border-radius:4px; font-size:12px;">${d.count}회 적발</b></td></tr>`; }); } } else if (window.__modalData.type === 'eduscore') {
                tableHtml += '<th>날짜</th><th>사유</th><th>점수</th></tr></thead><tbody>';
                if (filtered.length === 0) tableHtml += '<tr><td colspan="3" style="text-align:center; padding:40px; color:#95a5a6;">해당 기간에 기록이 없습니다.</td></tr>';
                else {
                    filtered.forEach(d => {
                        tableHtml += `<tr><td style="color:#7f8c8d;">${d.score_date}</td><td><b style="color:#2c3e50;">${d.display_reason}</b></td><td><b style="color:#e74c3c; background:#fdedec; padding:4px 8px; border-radius:4px; font-size:12px;">+${d.calculated_score}점</b></td></tr>`;
                    });
                }
            }
                tableHtml += '</tbody></table>'; document.getElementById('modal-table-area').innerHTML = tableHtml;
            };
            window.__renderModalTable(7);
        }
    } catch (err) { contentArea.innerHTML = `<div style="text-align:center;"><h3 style="color:#e74c3c;">오류 발생</h3><p>${err.message}</p></div>`; }
};

// =========================================================
// 💡 글로벌 상태 변수 (수시 전용)
// =========================================================
window.__currentSusiTab = '통합 검색';
window.__susiMasterData = [];
window.__susiFilterSearch = "";
window.__susiFilterStream = "전체";
window.__susiFilterType = "전체";

window.__susiGradeFilter = "all";
window.__susiGpaValue = "";
window.__susiCustomMin = "";
window.__susiCustomMax = "";

window.__susiViewAllMode = false;
window.__susiViewAllStream = '';

// 👇👇👇 [여기서부터 새로 추가!] 👇👇👇
window.__susiScoreMode = 'current'; // 수시 기준 성적 모드 (current 또는 avg)

window.__getSusiGrades = function() {
    const scores = window.__currentStudentScores || [];
    const currentScore = scores.find(s => s.exam_label === window.__currentSummaryExam) || {};

    if (window.__susiScoreMode === 'current') {
        return {
            kor: Number(currentScore.kor_exp_grade) || 9, math: Number(currentScore.math_exp_grade) || 9, eng: Number(currentScore.eng_grade) || 9,
            tam1: Number(currentScore.tam1_exp_grade) || 9, tam2: Number(currentScore.tam2_exp_grade) || 9, hist: Number(currentScore.extra_grade) || 9
        };
    } else {
        // 누적 평균 모드 (4회 이상 시 최고/최저 제외 후 반올림)
        const calcAvgGrade = (key) => {
            const arr = scores.map(s => Number(s[key])).filter(v => !isNaN(v) && v > 0 && v <= 9);
            const count = arr.length;
            if (count === 0) return 9;
            if (count >= 4) {
                arr.sort((a, b) => a - b);
                arr.pop();   // 최하 등급(숫자가 가장 큰 것) 제외
                arr.shift(); // 최고 등급(숫자가 가장 작은 것) 제외
                const sum = arr.reduce((a, b) => a + b, 0);
                return Math.round(sum / arr.length);
            } else {
                const sum = arr.reduce((a, b) => a + b, 0);
                return Math.round(sum / count);
            }
        };
        return {
            kor: calcAvgGrade('kor_exp_grade'), math: calcAvgGrade('math_exp_grade'), eng: calcAvgGrade('eng_grade'),
            tam1: calcAvgGrade('tam1_exp_grade'), tam2: calcAvgGrade('tam2_exp_grade'), hist: calcAvgGrade('extra_grade')
        };
    }
};

window.__setSusiScoreMode = function(mode) {
    window.__susiScoreMode = mode;
    const grades = window.__getSusiGrades();
    window.__renderSusiMainLayout(grades);
};
// 👆👆👆 [추가 끝] 👆👆👆

// =========================================================
// 🎯 1. 액션 핸들러 및 상태 동기화
// =========================================================
window.__toggleSusiCustomGrade = function(val) {
    window.__susiGradeFilter = val;
    const box = document.getElementById('susi-custom-grade-box');
    if (box) box.style.display = (val === 'custom') ? 'flex' : 'none';
};

window.__changeSusiTab = function(tabName) {
    window.__currentSusiTab = tabName;
    window.__susiFilterSearch = "";
    window.__susiFilterStream = "전체";
    window.__susiFilterType = "전체";

    window.__susiViewAllMode = false;
    window.__susiViewAllStream = '';

    // 💡 [수정 완료] 옛날 코드 삭제 및 닫는 괄호 복구
    const grades = window.__getSusiGrades();
    window.__renderSusiMainLayout(grades);
}; // 👈 이 닫는 괄호가 빠져있었습니다!

window.__executeSusiSearch = function(isFromToggle = false) {
    const searchInput = document.getElementById('susi-search-input');
    const streamSelect = document.getElementById('susi-stream-filter');
    const typeSelect = document.getElementById('susi-type-filter');

    if (searchInput) window.__susiFilterSearch = searchInput.value.trim();
    if (streamSelect) window.__susiFilterStream = streamSelect.value;
    if (typeSelect) window.__susiFilterType = typeSelect.value;

    const gpaInput = document.getElementById('susi-my-gpa');
    const filterSelect = document.getElementById('susi-grade-filter');
    const minInput = document.getElementById('susi-min-gpa');
    const maxInput = document.getElementById('susi-max-gpa');

    if (gpaInput) window.__susiGpaValue = parseFloat(gpaInput.value) || "";
    if (filterSelect) window.__susiGradeFilter = filterSelect.value;
    if (minInput) window.__susiCustomMin = parseFloat(minInput.value) || "";
    if (maxInput) window.__susiCustomMax = parseFloat(maxInput.value) || "";

    if (isFromToggle === true) return;

    window.__susiViewAllMode = false;
    window.__susiViewAllStream = '';

    // 💡 [수정 완료] 옛날 코드 삭제
    const grades = window.__getSusiGrades();
    window.__renderSusiMainLayout(grades);
};

window.__toggleSusiViewAll = function(stream) {
    window.__executeSusiSearch(true);

    if (window.__susiViewAllMode && window.__susiViewAllStream === stream) {
        window.__susiViewAllMode = false;
        window.__susiViewAllStream = '';
    } else {
        window.__susiViewAllMode = true;
        window.__susiViewAllStream = stream;
    }

    // 💡 [수정 완료] 옛날 코드 삭제
    const grades = window.__getSusiGrades();
    window.__renderSusiMainLayout(grades);
};

// =========================================================
// 🎯 2. 최저 판독 엔진
// =========================================================
window.__checkCsatRequirement = function(reqStr, grades) {
    try {
        reqStr = String(reqStr || "").trim();
        if (!reqStr || reqStr === '-' || reqStr.includes('없음')) return true;

        const tamBest = Math.min(grades.tam1, grades.tam2);
        const tamAvg = (grades.tam1 + grades.tam2) / 2;

        const matchSum = reqStr.match(/(\d+)\s*합\s*(\d+)/);
        if (matchSum) {
            const reqCnt = parseInt(matchSum[1], 10);
            const reqSum = parseInt(matchSum[2], 10);
            let myTam = tamBest;
            if (reqStr.includes('탐(2)') || reqStr.includes('탐구(2)') || reqStr.includes('탐구 2과목') || reqStr.includes('평균')) myTam = tamAvg;
            let myGrades = [grades.kor, grades.math, grades.eng, myTam].sort((a, b) => a - b);
            let sum = 0;
            for (let i = 0; i < reqCnt; i++) sum += myGrades[i];

            const histMatch = reqStr.match(/한(?:국사)?\s*(\d+)/);
            if (histMatch) {
                const reqHist = parseInt(histMatch[1], 10);
                if (grades.hist > reqHist) return false;
            }
            return sum <= reqSum;
        }

        const matchEach = reqStr.match(/(\d+)개\s*(?:영역)?\s*(?:각)?\s*(\d+)등급/);
        if (matchEach) {
            const reqCnt = parseInt(matchEach[1], 10);
            const reqGrade = parseInt(matchEach[2], 10);
            let myGrades = [grades.kor, grades.math, grades.eng, tamBest].sort((a, b) => a - b);
            let passCnt = 0;
            for (let i = 0; i < 4; i++) { if (myGrades[i] <= reqGrade) passCnt++; }
            return passCnt >= reqCnt;
        }
        return null;
    } catch (e) { return null; }
};

// =========================================================
// 🎯 3. 수시 지원 시뮬레이션 데이터 호출 (메인 진입점)
// =========================================================
window.__openSusiSimulation = async function() {
    const area = document.getElementById('susi-simulation-area');
    if (!area) return;

    const univArea = document.getElementById('univ-simulation-area');
    if (univArea) univArea.style.display = 'none';

    if (area.style.display === 'block') { area.style.display = 'none'; return; }
    area.style.display = 'block';

    area.innerHTML = `<div style="background:#fff; border-radius:12px; border:1px solid #dee2e6; box-shadow:0 6px 12px rgba(0,0,0,0.04); padding:25px; text-align:center; color:#8e44ad; font-weight:bold; font-size:14px;">⏳ 수퍼베이스 수시 마스터 DB를 실시간 동기화하는 중입니다...</div>`;

    // 💡 [수정 완료] 옛날 코드 삭제 및 단일 함수 호출로 변경
    const grades = window.__getSusiGrades();

    if (!window.__susiMasterData || window.__susiMasterData.length === 0) {
        let allData = []; let fetchMore = true; let startIdx = 0;
        try {
            while (fetchMore) {
                const { data, error } = await _supabase.from('susi_master_all').select('*').order('id', { ascending: true }).range(startIdx, startIdx + 999); // 💡 [버그 수정] 정렬 고정
                if (error) throw error;
                if (data && data.length > 0) {
                    allData = allData.concat(data); startIdx += 1000;
                    if (data.length < 1000) fetchMore = false;
                } else { fetchMore = false; }
            }
            window.__susiMasterData = allData;
        } catch (err) {
            area.innerHTML = `<div style="text-align:center; padding:30px; color:#e74c3c; font-weight:bold;">⚠️ 데이터 로드 실패: ${err.message}</div>`;
            return;
        }
    }

    window.__renderSusiMainLayout(grades);
};

// =========================================================
// 🎯 4. 메인 레이아웃 렌더링
// =========================================================
window.__renderSusiMainLayout = function(grades) {
    const area = document.getElementById('susi-simulation-area');
    if (!area) return;

    const score = window.__currentStudentScores.find(s => s.exam_label === window.__currentSummaryExam) || {};
    const mathChoice = score.math_choice ? `(${score.math_choice.replace('미적분','미적')})` : '';

    const t1 = score.tam1_name || "";
    const t2 = score.tam2_name || "";
    const isSci = (subj) => /(물리|화학|생명|지구|지학)/.test(subj);
    let tamLabel = "탐";
    if (t1 && t2) {
        const sci1 = isSci(t1); const sci2 = isSci(t2);
        if (sci1 && sci2) tamLabel = "과탐";
        else if (!sci1 && !sci2) tamLabel = "사탐";
        else tamLabel = "사과탐";
    }

    // 👇 [추가] 툴팁 및 배지 텍스트 동적 계산
    const scoresArr = window.__currentStudentScores || [];
    const kCnt = scoresArr.filter(s => Number(s.kor_exp_grade) > 0).length;
    const mCnt = scoresArr.filter(s => Number(s.math_exp_grade) > 0).length;
    const t1Cnt = scoresArr.filter(s => Number(s.tam1_exp_grade) > 0).length;
    const t2Cnt = scoresArr.filter(s => Number(s.tam2_exp_grade) > 0).length;
    const tooltipMsg = `국(${kCnt}회) 수(${mCnt}회) 탐1(${t1Cnt}회) 탐2(${t2Cnt}회) 평균등급<br>※ 4회 이상 응시 시 최고/최저 제외 후 반올림`;

    const scoreTitle = window.__susiScoreMode === 'avg' ? '누적 평균(등급)' : '해당 모평(실제)';
    const scoreSummaryStr = `${scoreTitle}: <span style="color:#e74c3c; margin-left:4px;">국${grades.kor} 수${mathChoice}${grades.math} 영${grades.eng} 한${grades.hist} ${tamLabel}(${grades.tam1},${grades.tam2})</span>`;
    // 👆 [추가 끝]

    const categories = ['통합 검색', '논술', '의예', '치의예', '한의예', '수의예', '약학', '상위15개대', '과기원', '교대'];
    const tabsHtml = categories.map(cat => {
        const isActive = cat === window.__currentSusiTab;
        return `<button type="button" onclick="window.__changeSusiTab('${cat}')" style="background:${isActive?'#8e44ad':'#fff'}; color:${isActive?'#fff':'#7f8c8d'}; border:${isActive?'1px solid #8e44ad':'1px solid #dee2e6'}; padding:5px 14px; border-radius:20px; font-size:12px; font-weight:bold; cursor:pointer; transition:0.2s;">${cat}</button>`;
    }).join('');

    let typeFilterHtml = '';
    if (window.__currentSusiTab !== '논술') {
        let typeOptions = `
            <option value="전체" ${window.__susiFilterType==='전체'?'selected':''}>전체</option>
            <option value="교과" ${window.__susiFilterType==='교과'?'selected':''}>교과</option>
            <option value="종합" ${window.__susiFilterType==='종합'?'selected':''}>종합</option>
        `;
        if (window.__currentSusiTab === '통합 검색') {
            typeOptions += `<option value="논술" ${window.__susiFilterType==='논술'?'selected':''}>논술</option>`;
        }
        typeFilterHtml = `
            <div style="display:flex; align-items:center; gap:6px;">
                <span style="color:#34495e; font-size:12px; font-weight:bold;">전형:</span>
                <select id="susi-type-filter" onchange="window.__executeSusiSearch()" style="padding:5px 8px; border-radius:4px; border:1px solid #bdc3c7; font-size:12px; color:#2c3e50; outline:none; cursor:pointer;">
                    ${typeOptions}
                </select>
            </div>
        `;
    }

    const viewAllBtnsHtml = `
        <div style="display:flex; align-items:center; gap:6px; margin-left:auto; border-left:2px solid #bdc3c7; padding-left:12px;">
            <button type="button" onclick="window.__toggleSusiViewAll('인문')" style="background:${window.__susiViewAllMode && window.__susiViewAllStream === '인문' ? '#8e44ad' : '#f4f6f7'}; color:${window.__susiViewAllMode && window.__susiViewAllStream === '인문' ? '#fff' : '#8e44ad'}; border:1px solid #8e44ad; padding:5px 10px; border-radius:4px; font-size:12px; font-weight:bold; cursor:pointer; transition:0.2s; box-shadow:0 1px 2px rgba(0,0,0,0.05);">📖 인문 전체보기</button>
            <button type="button" onclick="window.__toggleSusiViewAll('자연')" style="background:${window.__susiViewAllMode && window.__susiViewAllStream === '자연' ? '#27ae60' : '#f4f6f7'}; color:${window.__susiViewAllMode && window.__susiViewAllStream === '자연' ? '#fff' : '#27ae60'}; border:1px solid #27ae60; padding:5px 10px; border-radius:4px; font-size:12px; font-weight:bold; cursor:pointer; transition:0.2s; box-shadow:0 1px 2px rgba(0,0,0,0.05);">🔬 자연 전체보기</button>
        </div>
    `;

    const controlHtml = `
        <div style="display:flex; align-items:center; flex-wrap:wrap; gap:12px; width:100%; background:#f4f6f7; padding:10px 15px; border-radius:8px; border:1px solid #ecf0f1;">

            <div style="display:flex; gap:4px; background:#e0e6ed; padding:4px; border-radius:8px; border:1px solid #bdc3c7;">
                <button onclick="window.__setSusiScoreMode('current')" style="padding:4px 10px; border-radius:6px; border:none; font-size:12px; font-weight:bold; cursor:pointer; transition:0.2s; ${window.__susiScoreMode === 'current' ? 'background:#3498db; color:#fff; box-shadow:0 2px 4px rgba(0,0,0,0.1);' : 'background:transparent; color:#7f8c8d;'}">해당 모평</button>
                <div style="position:relative; display:inline-block;"
                     onmouseenter="this.querySelector('.susi-tt').style.opacity=1; this.querySelector('.susi-tt').style.visibility='visible';"
                     onmouseleave="this.querySelector('.susi-tt').style.opacity=0; this.querySelector('.susi-tt').style.visibility='hidden';">
                    <button onclick="window.__setSusiScoreMode('avg')" style="padding:4px 10px; border-radius:6px; border:none; font-size:12px; font-weight:bold; cursor:help; transition:0.2s; ${window.__susiScoreMode === 'avg' ? 'background:#3498db; color:#fff; box-shadow:0 2px 4px rgba(0,0,0,0.1); text-decoration:none;' : 'background:transparent; color:#7f8c8d; text-decoration: underline dotted #bdc3c7; text-underline-offset: 3px;'}">누적 평균</button>
                    <div class="susi-tt" style="visibility:hidden; opacity:0; position:absolute; bottom:120%; left:50%; transform:translateX(-50%); background:rgba(44, 62, 80, 0.95); color:#fff; padding:8px 12px; border-radius:6px; font-size:11px; white-space:nowrap; z-index:100; transition:0.2s; pointer-events:none; box-shadow:0 4px 6px rgba(0,0,0,0.1); line-height:1.5; text-align:center;">
                        ${tooltipMsg}
                    </div>
                </div>
            </div>
            <div style="width:1px; height:18px; background:#bdc3c7; margin:0 2px;"></div>
            <div style="display:flex; align-items:center; gap:6px;">
                <span style="color:#e67e22; font-size:13px; font-weight:bold;">🎯 내 내신:</span>
                <input type="number" id="susi-my-gpa" value="${window.__susiGpaValue}" step="0.1" style="width:55px; padding:5px; border:1px solid #e67e22; color:#e67e22; border-radius:4px; font-weight:bold; outline:none; text-align:center; font-size:12px;">
            </div>

            <div style="display:flex; align-items:center; gap:6px;">
                <span style="color:#7f8c8d; font-size:12px; font-weight:bold;">내신 필터:</span>
                <select id="susi-grade-filter" onchange="window.__toggleSusiCustomGrade(this.value); window.__executeSusiSearch();" style="padding:5px 8px; border-radius:4px; border:1px solid #bdc3c7; font-size:12px; font-weight:bold; color:#2c3e50; outline:none; cursor:pointer;">
                    <option value="all" ${window.__susiGradeFilter==='all'?'selected':''}>전체 보기</option>
                    <option value="0.3" ${window.__susiGradeFilter==='0.3'?'selected':''}>적정 (±0.3)</option>
                    <option value="0.5" ${window.__susiGradeFilter==='0.5'?'selected':''}>폭넓게 (±0.5)</option>
                    <option value="up" ${window.__susiGradeFilter==='up'?'selected':''}>상향 지원</option>
                    <option value="down" ${window.__susiGradeFilter==='down'?'selected':''}>안정 지원</option>
                    <option value="custom" ${window.__susiGradeFilter==='custom'?'selected':''}>직접 지정</option>
                </select>
            </div>

            <div id="susi-custom-grade-box" style="display:${window.__susiGradeFilter==='custom'?'flex':'none'}; align-items:center; gap:4px;">
                <input type="number" id="susi-min-gpa" value="${window.__susiCustomMin}" step="0.1" style="width:50px; padding:5px; border:1px solid #bdc3c7; border-radius:4px; font-size:12px; text-align:center; outline:none;">
                <span style="color:#7f8c8d; font-size:12px;">~</span>
                <input type="number" id="susi-max-gpa" value="${window.__susiCustomMax}" step="0.1" style="width:50px; padding:5px; border:1px solid #bdc3c7; border-radius:4px; font-size:12px; text-align:center; outline:none;">
            </div>

            <div style="width:1px; height:18px; background:#bdc3c7; margin:0 2px;"></div>

            <div style="display:flex; align-items:center; gap:6px;">
                <span style="color:#34495e; font-size:12px; font-weight:bold;">계열:</span>
                <select id="susi-stream-filter" onchange="window.__executeSusiSearch()" style="padding:5px 8px; border-radius:4px; border:1px solid #bdc3c7; font-size:12px; color:#2c3e50; outline:none; cursor:pointer;">
                    <option value="전체" ${window.__susiFilterStream==='전체'?'selected':''}>전체</option>
                    <option value="인문" ${window.__susiFilterStream==='인문'?'selected':''}>인문</option>
                    <option value="자연" ${window.__susiFilterStream==='자연'?'selected':''}>자연</option>
                </select>
            </div>

            ${typeFilterHtml}

            <div style="display:flex; align-items:center; gap:6px; margin-left:${window.__susiViewAllMode ? '10px' : 'auto'};">
                <span style="color:#34495e; font-size:12px; font-weight:bold;">🔍 검색:</span>
                <input type="text" id="susi-search-input" value="${window.__susiFilterSearch}" placeholder="대학/학과/전형" onkeyup="if(event.key==='Enter') window.__executeSusiSearch()" style="background:#fff; border:1px solid #bdc3c7; color:#3498db; font-size:12px; outline:none; padding:5px 8px; border-radius:4px; font-weight:bold; width:130px;">
                <button type="button" onclick="window.__executeSusiSearch()" style="background:#3498db; color:#fff; border:none; padding:5px 12px; border-radius:4px; cursor:pointer; font-size:12px; font-weight:bold; box-shadow:0 1px 2px rgba(0,0,0,0.1);">조회</button>
            </div>

            ${viewAllBtnsHtml}
        </div>
    `;

    area.innerHTML = `
        <div style="background:#fff; border-radius:12px; overflow:hidden; border:1px solid #dee2e6; box-shadow:0 6px 12px rgba(0,0,0,0.04); margin-bottom:25px;">
            <div style="background:#fff; border-bottom:2px solid #dee2e6; display:flex; justify-content:space-between; padding:15px 20px; align-items:center;">
                <div style="color:#2c3e50; font-weight:900; font-size:16px;">🎓 수시 지원 시뮬레이터 보드</div>
                <div style="background:#e8f4f8; border:1px solid #3498db; color:#2980b9; padding:5px 12px; font-weight:bold; font-size:12px; border-radius:6px;">${scoreSummaryStr}</div>
            </div>
            <div style="padding:12px 20px; background:#fbfbfc; border-bottom:1px solid #dee2e6; display:flex; gap:6px; flex-wrap:wrap;">
                ${tabsHtml}
            </div>
            <div style="padding:15px 20px; background:#fdfdfd; border-bottom:1px solid #dee2e6; display:flex; align-items:center;">
                ${controlHtml}
            </div>
            <div id="susi-table-container" style="overflow-x:auto; background:#fff; max-height:650px; overflow-y:auto;"></div>
        </div>
    `;

    window.__renderSusiTable(grades);
};

// =========================================================
// 🎯 4. 수시 테이블 렌더링 (분교 강제 하향 절대 방어 코드 적용)
// =========================================================
window.__renderSusiTable = function(grades) {
    const container = document.getElementById('susi-table-container');
    if (!container || !window.__susiMasterData) return;

    // [초기 공백 화면 로직]
    if (!window.__susiViewAllMode) {
        const isNoSearch = window.__susiFilterSearch.trim() === "";
        const isNoStream = window.__susiFilterStream === "전체";
        const isNoType = window.__susiFilterType === "전체";
        const isNoGrade = window.__susiGradeFilter === "all";

        if (isNoSearch && isNoStream && isNoType && isNoGrade) {
            let helpTitle = "시뮬레이션할 조건을 설정해 주세요.";
            let helpDesc = `상단의 <span style="color:#e67e22;">[내신 필터]</span>, <span style="color:#34495e;">[계열/전형]</span>을 선택하거나<br>우측 <span style="color:#3498db;">[검색창]</span>에 대학명/학과명을 입력하시면 결과가 표시됩니다.`;
            if (window.__currentSusiTab !== '통합 검색') helpTitle = `[${window.__currentSusiTab}] 명단을 조회하려면 조건을 설정해 주세요.`;

            container.innerHTML = `
                <div style="text-align:center; padding:80px 20px; background:#fff; border:2px dashed #bdc3c7; border-radius:12px; margin:15px 0; box-shadow:0 4px 10px rgba(0,0,0,0.02);">
                    <div style="font-size:45px; margin-bottom:15px; opacity:0.8;">🔍</div>
                    <div style="font-size:18px; font-weight:900; color:#2c3e50; margin-bottom:10px;">${helpTitle}</div>
                    <div style="font-size:13px; color:#7f8c8d; line-height:1.6; font-weight:bold;">${helpDesc}</div>
                </div>
            `;
            return;
        }
    }

    let filteredData = window.__susiMasterData;

    if (window.__currentSusiTab !== '통합 검색') {
        filteredData = filteredData.filter(x => String(x.category || "").trim() === window.__currentSusiTab);
    }

    if (window.__susiViewAllMode) {
        filteredData = filteredData.filter(x => String(x.stream || "").includes(window.__susiViewAllStream));
    } else if (window.__susiFilterStream !== '전체') {
        filteredData = filteredData.filter(x => String(x.stream || "").includes(window.__susiFilterStream));
    }

    if (window.__susiFilterType !== '전체') {
        filteredData = filteredData.filter(x => {
            const admType = String(x.admission_type || ""); const admName = String(x.admission_name || ""); const cat = String(x.category || "");
            if (window.__susiFilterType === '교과') return admType.includes('교과') || admName.includes('교과');
            if (window.__susiFilterType === '종합') return admType.includes('종합') || admName.includes('종합');
            if (window.__susiFilterType === '논술') return admType.includes('논술') || cat.includes('논술');
            return true;
        });
    }

    if (window.__susiFilterSearch !== "") {
        const keyword = window.__susiFilterSearch.toLowerCase();
        filteredData = filteredData.filter(x => `${x.univ_name} ${x.dept_name} ${x.admission_name} ${x.admission_type} ${x.category}`.toLowerCase().includes(keyword));
    }

    if (!window.__susiViewAllMode && window.__susiGradeFilter !== 'all') {
        const myGpa = window.__susiGpaValue; const mode = window.__susiGradeFilter; const cMin = window.__susiCustomMin; const cMax = window.__susiCustomMax;
        filteredData = filteredData.filter(item => {
            const parseGrade = (str) => { if (!str || str === '-') return null; const match = str.match(/[\d\.]+/); return match ? parseFloat(match[0]) : null; };
            const g = parseGrade(item.grade_2025) || parseGrade(item.cut_2025) || parseGrade(item.grade_2024);
            if (!g) return false;
            if (mode === '0.3') return g >= myGpa - 0.3 && g <= myGpa + 0.3;
            if (mode === '0.5') return g >= myGpa - 0.5 && g <= myGpa + 0.5;
            if (mode === 'up') return g < myGpa;
            if (mode === 'down') return g >= myGpa;
            if (mode === 'custom') return g >= cMin && g <= cMax;
            return true;
        });
    }

    if (filteredData.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:50px; color:#95a5a6; font-size:15px; font-weight:bold; background:#f8f9fa; border-radius:8px;">해당 조건에 맞는 데이터가 없습니다.</div>`;
        return;
    }

    const highlight = (text) => {
        if (!text || !window.__susiFilterSearch) return text;
        const regex = new RegExp(`(${window.__susiFilterSearch})`, 'gi');
        return String(text).replace(regex, `<span style="background:#f1c40f; color:#000; padding:0 2px; border-radius:2px;">$1</span>`);
    };

    // =========================================================================
    // 💡 [초강력 번역 및 정렬 엔진] - 분교 캠퍼스 무조건 하위권 박제
    // =========================================================================
    const univRankOrder = [
        "서울대", "연세대", "고려대", "서강대", "성균관대", "한양대",
        "이화여대", "중앙대", "경희대", "한국외대", "서울시립대",
        "건국대", "동국대", "홍익대", "숙명여대", "국민대", "숭실대", "세종대", "단국대",
        "인하대", "아주대", "한양대(ERICA)", "항공대", "가천대", "광운대", "명지대", "상명대",
        "가톨릭대", "한국외대(글로벌)", "서울과기대", "성신여대", "동덕여대", "덕성여대", "서울여대",
        "삼육대", "한성대", "서경대", "한국교원대", "경기대", "인천대"
    ];

    const normalizeUnivName = (name) => {
        let n = String(name || "").trim();
        n = n.replace(/대학교/g, "대").replace(/대학/g, "대");
        if (n.includes("한국외국어대")) n = n.replace("한국외국어대", "한국외대");
        if (n.includes("이화여자대")) n = n.replace("이화여자대", "이화여대");
        if (n.includes("숙명여자대")) n = n.replace("숙명여자대", "숙명여대");
        if (n.includes("성신여자대")) n = n.replace("성신여자대", "성신여대");
        if (n.includes("동덕여자대")) n = n.replace("동덕여자대", "동덕여대");
        if (n.includes("덕성여자대")) n = n.replace("덕성여자대", "덕성여대");
        if (n.includes("서울여자대")) n = n.replace("서울여자대", "서울여대");
        if (n === "과기대" || n.includes("과학기술대")) n = n.replace("과학기술대", "과기대");
        return n;
    };

    // 💡 [분교 판별기] 세종대학교 본교만 예외 처리하고 나머진 전부 잡아냄
    const isBranchCampus = (name) => {
        if (name === "세종대" || name === "세종대학교") return false;
        // 괄호 안에 들어가 있든, 그냥 이름에 붙어있든 키워드만 있으면 분교로 판정
        const branches = ["세종", "에리카", "ERICA", "미래", "글로컬", "천안", "와이즈", "WISE", "다빈치", "바이오", "글로벌", "메디컬", "원주", "국제"];
        return branches.some(b => name.includes(b));
    };

    const getUnivRank = (rawName) => {
        const uName = normalizeUnivName(rawName);

        // 특별 예외: 에리카와 외대글로벌은 univRankOrder 서열표에 직접 명시된 순위를 따름
        if (uName.includes("ERICA") || uName.includes("에리카")) return univRankOrder.indexOf("한양대(ERICA)");
        if (uName.includes("외대") && uName.includes("글로벌")) return univRankOrder.indexOf("한국외대(글로벌)");

        // 🚨 절대 규칙: 그 외의 모든 분교(예: 고려대(세종), 연세대(미래) 등)는 무조건 랭킹에서 아웃!
        if (isBranchCampus(uName)) return 999;

        // 본교일 때만 서열표에서 순위를 찾아줌
        const idx = univRankOrder.findIndex(u => uName.startsWith(u));
        return idx !== -1 ? idx : 999;
    };

    const getCategoryRank = (rawUniv, rawDept, rawRegion) => {
        const u = normalizeUnivName(rawUniv);
        const d = String(rawDept || "").trim();
        const r = String(rawRegion || "").trim();

        // 0순위: 메디컬 (캠퍼스 불문 최상위)
        if (/(의예|의학|의과)/.test(d) && !/(식물|의공|의생명|의료|의과학|스포츠|수의|치의|한의|창의)/.test(d)) return 10;
        if (/(치의예|치의학)/.test(d)) return 11;
        if (/(한의예|한의학)/.test(d)) return 12;
        if (/(수의예|수의과)/.test(d)) return 13;
        if (/(약학|약대)/.test(d) && !/(신약|제약|약과학|한약)/.test(d)) return 14;

        // 세종대학교 본교 보호
        if (u === "세종대") return 20;

        // 🚨 1순위 강제 패널티: 분교는 무조건 하위 카테고리(35)로 밀어버림!
        if (isBranchCampus(u)) return 35;

        // 2순위: 서열표 등록 대학
        const isRanked = univRankOrder.some(rankU => u.startsWith(rankU));
        if (isRanked) return 20;

        // 3순위: 기타 인서울/경기/지거국 등
        if (r.includes("서울")) return 21;
        if (r.includes("경기") || r.includes("인천")) return 30;
        if (/(부산대|경북대|전남대|충남대|전북대|충북대|강원대|경상국립대|제주대)/.test(u)) return 40;

        return 50;
    };

    // 정밀 정렬 실행 엔진
    filteredData.sort((a, b) => {
        const rawUA = String(a.univ_name || "").trim();
        const rawUB = String(b.univ_name || "").trim();
        const rawDA = String(a.dept_name || "").trim();
        const rawDB = String(b.dept_name || "").trim();
        const rawRA = String(a.region || "").trim();
        const rawRB = String(b.region || "").trim();

        // 1차: 그룹(메디컬 > 주요대 > 지방/분교) 판별
        const catA = getCategoryRank(rawUA, rawDA, rawRA);
        const catB = getCategoryRank(rawUB, rawDB, rawRB);
        if (catA !== catB) return catA - catB;

        // 2차: 서열표 순위 판별
        const rankA = getUnivRank(rawUA);
        const rankB = getUnivRank(rawUB);
        if (rankA !== rankB) return rankA - rankB;

        // 3차: 만약 대학까지 똑같다면 학과명으로 가나다순
        return rawDA.localeCompare(rawDB, 'ko');
    });

    // =========================================================================
    // 💡 [렌더링 분기 1] 전체보기 모드 ON -> 5단 압축 요약 테이블
    // =========================================================================
    if (window.__susiViewAllMode) {
        const univGroups = {};
        const orderedUnivs = [];

        filteredData.forEach(item => {
            const uName = String(item.univ_name || "기타대학").trim();
            if (!univGroups[uName]) {
                univGroups[uName] = [];
                orderedUnivs.push(uName);
            }
            univGroups[uName].push(item);
        });

        const titleText = `[${window.__currentSusiTab}] ${window.__susiViewAllStream} 전체보기`;

        let html = `
            <div style="padding:10px 15px; background:#f4f6f7; border-bottom:2px solid #bdc3c7; display:flex; justify-content:space-between; align-items:center; position:sticky; top:0; z-index:10;">
                <div style="font-size:14px; font-weight:900; color:#2c3e50;">📌 ${titleText} <span style="font-size:12px; font-weight:normal; color:#7f8c8d; margin-left:8px;">(조건 동일 학과 그룹핑 모드)</span></div>
                <button type="button" onclick="window.__toggleSusiViewAll('${window.__susiViewAllStream}')" style="background:none; border:none; cursor:pointer; color:#e74c3c; font-size:16px; font-weight:bold;">닫기 ✖</button>
            </div>
            <style>
                .susi-board-real { width:100%; border-collapse:collapse; text-align:left; font-size:12px; color:#2c3e50; min-width:900px; background:#fff; }
                .susi-board-real th { background:rgba(0,0,0,0.03); padding:10px; font-weight:bold; color:#34495e; text-align:center; border-bottom:1px solid #dee2e6; border-right:1px solid #ecf0f1; position:sticky; top:43px; z-index:9; }
                .susi-board-real td { padding:10px 12px; border-bottom:1px solid #ecf0f1; border-right:1px solid #ecf0f1; vertical-align:middle; background:#fdfdfd; }
                .dept-card { background:#fff; border:1px solid #e2e8f0; border-radius:6px; padding:4px 8px; font-size:12px; color:#34495e; font-weight:bold; box-shadow:0 1px 2px rgba(0,0,0,0.02); display:inline-block; }
            </style>
            <table class="susi-board-real">
                <thead><tr>
                    <th style="width:12%;">대학명</th>
                    <th style="width:40%;">전형 및 모집단위</th>
                    <th style="width:25%;">수능최저기준</th>
                    <th style="width:8%;">충족여부</th>
                    <th style="width:15%;">고사일정</th>
                </tr></thead>
                <tbody>
        `;

        orderedUnivs.forEach(univ => {
            const itemsInUniv = univGroups[univ];
            const subGroups = {};

            itemsInUniv.forEach(item => {
                const isNonsul = item.category === '논술';
                const admKey = highlight(item.admission_name || item.admission_type) || "일반";
                const reqKey = item.csat_req || "없음";
                const dateKey = item.exam_date || "-";

                const groupKey = `${admKey}_${reqKey}_${dateKey}`;

                if (!subGroups[groupKey]) {
                    subGroups[groupKey] = {
                        admName: admKey,
                        req: reqKey,
                        date: dateKey,
                        isNonsul: isNonsul,
                        depts: []
                    };
                }
                subGroups[groupKey].depts.push(item);
            });

            const subGroupKeys = Object.keys(subGroups);
            const totalRows = subGroupKeys.length;

            subGroupKeys.forEach((key, index) => {
                const groupData = subGroups[key];
                html += `<tr>`;

                if (index === 0) {
                    html += `<td rowspan="${totalRows}" style="text-align:center; font-weight:900; font-size:14px; color:#2c3e50; border-right:2px solid #ecf0f1; background:#fbfbfc; vertical-align:middle;">${highlight(univ)}</td>`;
                }

                const MAX_DEPTS = 3;
                let deptsHtml = `
                    <div style="color:${groupData.isNonsul ? '#3498db' : '#e67e22'}; font-weight:bold; font-size:12px; margin-bottom:6px;">[${groupData.admName}]</div>
                    <div style="display:flex; flex-wrap:wrap; gap:4px; align-items:center;">
                `;

                const displayDepts = groupData.depts.slice(0, MAX_DEPTS);
                displayDepts.forEach(item => {
                    deptsHtml += `
                        <span style="background:#fff; border:1px solid #bdc3c7; padding:4px 8px; border-radius:4px; font-size:12px; color:#34495e; font-weight:bold; box-shadow:0 1px 2px rgba(0,0,0,0.02); display:inline-block;">
                            ${highlight(item.dept_name)}
                        </span>
                    `;
                });

                if (groupData.depts.length > MAX_DEPTS) {
                    deptsHtml += `<span style="font-size:11px; color:#7f8c8d; font-weight:bold; margin-left:2px; background:#f4f6f7; padding:4px 8px; border-radius:4px; border:1px solid #ecf0f1;">...외 ${groupData.depts.length - MAX_DEPTS}개</span>`;
                }
                deptsHtml += `</div>`;

                html += `
                    <td>${deptsHtml}</td>
                    <td style="color:#34495e; font-size:11px; line-height:1.5;">${groupData.req}</td>
                `;

                const isMet = window.__checkCsatRequirement(groupData.req, grades);
                let statusBadge = `<span style="color:#7f8c8d; font-size:16px;">🟡</span>`;
                if (isMet === true) statusBadge = `<span style="color:#2ecc71; font-size:18px;">🟢</span>`;
                if (isMet === false) statusBadge = `<span style="color:#e74c3c; font-size:18px;">🔴</span>`;

                html += `<td style="text-align:center;">${statusBadge}</td>`;

                let dateHtml = groupData.date && groupData.date !== '-'
                    ? `<div style="font-size:11px; color:#fff; background:#e74c3c; padding:4px 8px; border-radius:12px; display:inline-block; font-weight:bold; box-shadow:0 2px 4px rgba(231,76,60,0.2);">📅 ${groupData.date}</div>`
                    : '<span style="color:#bdc3c7; font-size:11px;">-</span>';

                html += `<td style="text-align:center;">${dateHtml}</td></tr>`;
            });
        });

        html += `</tbody></table>`;
        container.innerHTML = html;
        return;
    }

    // =========================================================================
    // 💡 [렌더링 분기 2] 기본 모드 -> 프리미엄 상세 카드 뷰
    // =========================================================================
    let cardsHtml = '';
    filteredData.forEach(item => {
        const reqStr = item.csat_req || '없음';
        const isMet = window.__checkCsatRequirement(reqStr, grades);

        let badgeColor = '#95a5a6'; let badgeBg = '#f4f6f7'; let badgeText = '확인<br>필요'; let icon = '🟡';
        if (isMet === true) { badgeColor = '#27ae60'; badgeBg = '#e9f7ef'; badgeText = '충족'; icon = '🟢'; }
        else if (isMet === false) { badgeColor = '#c0392b'; badgeBg = '#fdedec'; badgeText = '미달'; icon = '🔴'; }
        if (reqStr.includes('없음') || reqStr === '-') { badgeColor = '#2980b9'; badgeBg = '#ebf5fb'; badgeText = '최저<br>없음'; icon = '🔵'; }

        const csatBadgeHtml = `<div style="display:flex; flex-direction:column; align-items:center; justify-content:center; background:${badgeBg}; border:1px solid ${badgeColor}; border-radius:8px; padding:6px 12px; min-width:60px; box-shadow:0 2px 4px rgba(0,0,0,0.02);"><div style="font-size:16px; margin-bottom:2px;">${icon}</div><div style="font-size:12px; font-weight:900; color:${badgeColor}; text-align:center; line-height:1.1;">${badgeText}</div></div>`;

        const isNonsul = item.category === '논술';
        let detailBoxHtml = '';
        if (isNonsul) {
            detailBoxHtml = `
                <div style="background:#fdfdfd; border:1px solid #e2e8f0; border-radius:8px; padding:12px; margin-top:12px;">
                    <div style="font-size:12px; color:#8e44ad; font-weight:bold; margin-bottom:6px;">📌 전형 상세 정보 (논술)</div>
                    <div style="font-size:12px; color:#34495e; line-height:1.6; word-break:keep-all;">
                        <span style="color:#7f8c8d; font-weight:bold; display:inline-block; width:60px;">출제범위:</span> ${item.exam_scope || '-'}<br>
                        <span style="color:#7f8c8d; font-weight:bold; display:inline-block; width:60px;">논술유형:</span> ${item.nonsul_type || '-'}<br>
                        <span style="color:#7f8c8d; font-weight:bold; display:inline-block; width:60px;">시험정보:</span> ${item.exam_info || '-'}<br>
                        <span style="color:#7f8c8d; font-weight:bold; display:inline-block; width:60px;">내신반영:</span> ${item.gpa_subjects || '-'}
                    </div>
                </div>
            `;
        } else {
            detailBoxHtml = `
                <div style="background:#fdfdfd; border:1px solid #e2e8f0; border-radius:8px; padding:12px; margin-top:12px;">
                    <div style="font-size:12px; color:#2980b9; font-weight:bold; margin-bottom:6px;">📌 전형 상세 정보</div>
                    <div style="font-size:12px; color:#34495e; line-height:1.6; word-break:keep-all;">
                        <span style="color:#7f8c8d; font-weight:bold;">반영비율:</span> ${item.gpa_ratio || '-'}<br>
                        <span style="color:#7f8c8d; font-weight:bold;">반영과목:</span> ${item.gpa_subjects || '-'} <span style="color:#bdc3c7; margin:0 4px;">|</span> <span style="color:#7f8c8d; font-weight:bold;">진로선택:</span> ${item.career_subjects || '-'}<br>
                        <span style="color:#7f8c8d; font-weight:bold;">필요서류:</span> ${item.req_docs || '-'} <span style="color:#bdc3c7; margin:0 4px;">|</span> <span style="color:#7f8c8d; font-weight:bold;">복수지원:</span> ${item.multiple_apply || '-'}<br>
                        ${item.quota_change && item.quota_change !== '-' ? `<span style="color:#3498db; font-weight:bold;">인원증감:</span> ${item.quota_change}<br>` : ''}
                        ${item.changes_yoy && item.changes_yoy !== '-' ? `<span style="color:#e67e22; font-weight:bold;">전형변경:</span> ${item.changes_yoy}<br>` : ''}
                        ${item.note && item.note !== '-' ? `<span style="color:#c0392b; font-weight:bold;">유의사항:</span> ${item.note}` : ''}
                    </div>
                </div>
            `;
        }

        const cutLabel = isNonsul ? '입결(논술)' : '입결(컷)';
        const cut25 = item.cut_2025 || item.grade_2025 || '-';
        const cut24 = item.cut_2024 || item.grade_2024 || '-';
        const cut23 = item.cut_2023 || item.grade_2023 || '-';

        cardsHtml += `
        <div style="background:#fff; border:1px solid #bdc3c7; border-radius:10px; margin-bottom:15px; box-shadow:0 4px 10px rgba(0,0,0,0.05); overflow:hidden; transition:transform 0.2s;">
            <div style="display:flex; justify-content:space-between; align-items:center; padding:15px 20px; border-bottom:1px solid #ecf0f1;">
                <div>
                    <div style="font-size:20px; font-weight:900; color:#2c3e50; margin-bottom:6px; display:flex; align-items:center; gap:8px;">
                        <span style="color:#2980b9;">[${highlight(item.univ_name)}]</span> ${highlight(item.dept_name)}
                    </div>
                    <div style="font-size:13px; color:#7f8c8d; font-weight:bold; display:flex; align-items:center; flex-wrap:wrap; gap:6px;">
                        <span style="color:#e67e22; background:#fef5e7; padding:2px 6px; border-radius:4px;">${highlight(item.admission_type)} (${highlight(item.admission_name)})</span>
                        <span style="color:#bdc3c7;">|</span> <span style="color:#34495e;">모집 ${item.quota || '-'}명</span> <span style="color:#bdc3c7;">|</span> 자격: ${item.eligibility || '제한없음'}
                    </div>
                </div>
                <div>${csatBadgeHtml}</div>
            </div>

            <div style="padding:15px 20px; background:#fbfbfc; border-bottom:1px solid #ecf0f1;">
                <div style="display:grid; grid-template-columns: 1fr 1fr; gap:12px;">
                    <div style="background:#fff; border:1px solid #e2e8f0; padding:12px; border-radius:8px; box-shadow:0 1px 2px rgba(0,0,0,0.02);">
                        <div style="font-size:11px; color:#95a5a6; margin-bottom:6px; font-weight:bold;">📝 전형방법</div>
                        <div style="font-size:13px; color:#2c3e50; font-weight:bold; line-height:1.4; word-break:keep-all;">${item.selection_method || '-'}</div>
                    </div>
                    <div style="background:#fff; border:1px solid #e2e8f0; padding:12px; border-radius:8px; box-shadow:0 1px 2px rgba(0,0,0,0.02);">
                        <div style="font-size:11px; color:#95a5a6; margin-bottom:6px; font-weight:bold;">🎯 수능 최저학력기준</div>
                        <div style="font-size:13px; color:#2c3e50; font-weight:bold; line-height:1.4; word-break:keep-all;">${reqStr}</div>
                    </div>
                </div>
                ${detailBoxHtml}
            </div>

            <div style="padding:15px 20px; background:#fdfdfd; display:grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap:12px;">
                <div style="background:#fff; border:1px solid #e2e8f0; padding:10px 12px; border-radius:8px;">
                    <div style="font-size:11px; color:#95a5a6; margin-bottom:6px; font-weight:bold;">📊 3개년 ${cutLabel} <span style="font-weight:normal;">(25→24→23)</span></div>
                    <div style="font-size:14px; color:#e67e22; font-weight:900;">${cut25} <span style="color:#bdc3c7; font-size:12px;">→</span> ${cut24} <span style="color:#bdc3c7; font-size:12px;">→</span> ${cut23}</div>
                </div>
                <div style="background:#fff; border:1px solid #e2e8f0; padding:10px 12px; border-radius:8px;">
                    <div style="font-size:11px; color:#95a5a6; margin-bottom:6px; font-weight:bold;">🔥 3개년 경쟁률</div>
                    <div style="font-size:14px; color:#3498db; font-weight:900;">${item.comp_rate_25||'-'} <span style="color:#bdc3c7; font-size:12px;">→</span> ${item.comp_rate_24||'-'} <span style="color:#bdc3c7; font-size:12px;">→</span> ${item.comp_rate_23||'-'}</div>
                </div>
                <div style="background:#fff; border:1px solid #e2e8f0; padding:10px 12px; border-radius:8px;">
                    <div style="font-size:11px; color:#95a5a6; margin-bottom:6px; font-weight:bold;">🔄 3개년 충원율</div>
                    <div style="font-size:14px; color:#27ae60; font-weight:900;">${item.turnover_2025||'-'} <span style="color:#bdc3c7; font-size:12px;">→</span> ${item.turnover_2024||'-'} <span style="color:#bdc3c7; font-size:12px;">→</span> ${item.turnover_2023||'-'}</div>
                </div>
            </div>

            ${item.exam_date && item.exam_date !== '-' ? `
            <div style="padding:12px 20px; background:${isNonsul ? '#f4ecf7' : '#ebf5fb'}; border-top:1px solid ${isNonsul ? '#d7bde2' : '#d6eaf8'}; display:flex; justify-content:flex-end;">
                <div style="background:#e74c3c; color:#fff; padding:6px 12px; border-radius:20px; font-size:13px; font-weight:bold; box-shadow:0 2px 4px rgba(231,76,60,0.3);">📅 고사일: ${item.exam_date}</div>
            </div>
            ` : ''}
        </div>
        `;
    });

    container.innerHTML = `<div style="padding:10px; max-width:1200px; margin:0 auto; background:#f4f6f7; border-radius:8px;">${cardsHtml}</div>`;
};

// =========================================================
// 💡 [신규] 상세 화면 공용 도우미
// - 요청 번호: 학생/시험을 빠르게 바꿀 때 늦게 온 결과가 화면을 덮어쓰지 않게 함
// - 모의고사 캐시: 전체 성적/정오표/문항정보/단원맵을 10분간 기억 (새 시험 업로드 직후엔 새로고침)
// - Esc: 상세 모달 → 학생 상세 순서로 닫기
// =========================================================
window.__detailSeq = 0;
window.__errataSeq = 0;
const MOCK_CACHE_MS = 10 * 60 * 1000;
window.__mockCache = { scores: {}, errata: {}, qinfo: {}, unitMap: {}, stats: {}, mine: {}, cutoffs: {} };
window.__statsRpcOk = false;

// 시험별 문항 정답 집계 (DB 함수) - 과목, 문항, 정답 인원, 응시 인원
window.__getExamStats = (ex) => window.__cachedFetch(window.__mockCache.stats, ex, () =>
    _supabase.rpc('mock_errata_stats', { p_exam: ex }).then(r => r));

// 학생 본인 정오표만
window.__getMyErrata = (ex, sid) => window.__cachedFetch(window.__mockCache.mine, ex + '|' + sid, () =>
    window.__fetchAllPages(opts => _supabase.from('mock_errata').select('*', opts).eq('exam_label', ex).eq('student_id', sid)
        .order('period', { ascending: true }).order('subject', { ascending: true }).order('seat_no', { ascending: true }), 'mock_errata(본인)'));

// 예전 방식: 시험 전체 정오표 (DB 함수가 없을 때만 사용)
window.__getAllErrata = (ex) => window.__cachedFetch(window.__mockCache.errata, ex, () =>
    window.__fetchAllPages(opts => _supabase.from('mock_errata').select('*', opts).eq('exam_label', ex)
        .order('student_id', { ascending: true }).order('period', { ascending: true })
        .order('subject', { ascending: true }).order('seat_no', { ascending: true }), 'mock_errata'));

// 문항 정보
window.__getQInfo = (ex) => window.__cachedFetch(window.__mockCache.qinfo, ex, () =>
    window.__fetchAllPages(opts => _supabase.from('mock_question_info').select('*', opts).eq('exam_label', ex)
        .order('subject', { ascending: true }).order('question_num', { ascending: true }), 'mock_question_info'));

// 💡 학생의 다른 시험 데이터를 뒤에서 하나씩 미리 받아둠 (DB 함수가 있을 때만, 학생을 바꾸면 중단)
window.__prefetchOtherExams = async function(sid, currentExam, seq) {
    if (!window.__statsRpcOk) return;
    const exams = (window.__currentStudentScores || []).map(s => s.exam_label).filter(ex => ex && ex !== currentExam);
    for (const ex of exams.reverse()) { // 최근 시험부터
        if (seq !== window.__detailSeq) return;
        try {
            await Promise.all([window.__getExamStats(ex), window.__getMyErrata(ex, sid), window.__getQInfo(ex)]);
        } catch (e) { return; }
    }
};

window.__cachedFetch = function(store, key, loader) {
    const now = Date.now();
    const hit = store[key];
    if (hit && now - hit.at < MOCK_CACHE_MS) return hit.promise;
    const promise = Promise.resolve().then(loader).then(r => {
        if (!r || r.error) delete store[key]; // 실패한 결과는 기억하지 않음
        return r;
    }, e => { delete store[key]; throw e; });
    store[key] = { at: now, promise };
    return promise;
};

window.__closeStudentDetail = function() {
    const detail = document.getElementById('student-detail-section');
    if (!detail || detail.style.display === 'none') return false;
    detail.style.display = 'none';
    const dash = document.getElementById('dashboard');
    if (dash) dash.style.display = 'grid';
    const summary = document.getElementById('status-summary');
    if (summary) summary.style.display = 'block';
    const mainFoldBtn = document.getElementById('dashboard-fold-btn');
    if (mainFoldBtn) { mainFoldBtn.innerText = '바둑판 접기 ⬆'; mainFoldBtn.style.background = '#7f8c8d'; }
    return true;
};

document.addEventListener('keydown', function(e) {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const modal = document.getElementById('custom-detail-modal');
    if (modal && modal.style.display !== 'none') {
        modal.style.display = 'none';
        document.body.style.overflow = '';
        return;
    }
    window.__closeStudentDetail();
});

// =========================================================
// 💡 [신규 기능] 학생 검색 + 현재 교시 출결 요약
// - 검색: 이름/좌석 일부만 입력해도 걸러짐, 1명만 남으면 Enter로 상세 열기, Esc로 지우기
// - 요약: 현재(또는 선택한) 교시의 출결 상태별 인원, 누르면 그 학생들만 보기
// - 검색어/선택한 상태는 자동 새로고침 후에도 유지
// =========================================================
window.__searchTerm = '';
window.__statusFilter = null;
window.__periodCounts = {};

window.__escAttr = function(v) {
    return String(v == null ? '' : v).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
};

(function injectDashFilterStyle() {
    if (document.getElementById('dash-filter-style')) return;
    const st = document.createElement('style');
    st.id = 'dash-filter-style';
    st.textContent = '.dash-hidden{display:none !important;}';
    (document.head || document.body).appendChild(st);
})();

const PERIOD_STATUS_CHIPS = [
    { key: '1',        label: '출석',      color: '#27ae60', bg: '#eafaf1' },
    { key: '2',        label: '지각',      color: '#e67e22', bg: '#fef5e7' },
    { key: '3',        label: '결석',      color: '#e74c3c', bg: '#fdedec' },
    { key: 'move',     label: '이동',      color: '#8e44ad', bg: '#f4ecf7' },
    { key: 'schedule', label: '사유·일정', color: '#2980b9', bg: '#ebf5fb' },
    { key: 'none',     label: '미입력',    color: '#7f8c8d', bg: '#f2f3f4' }
];

window.__renderPeriodSummary = function() {
    const box = document.getElementById('period-summary');
    if (!box) return;
    const counts = window.__periodCounts || {};
    const known = PERIOD_STATUS_CHIPS.map(c => c.key);
    const otherCount = Object.keys(counts).filter(k => !known.includes(k)).reduce((sum, k) => sum + counts[k], 0);
    const chips = PERIOD_STATUS_CHIPS.map(c => ({ ...c, n: counts[c.key] || 0 }));
    if (otherCount > 0) chips.push({ key: '__other', label: '기타', color: '#34495e', bg: '#eef0f2', n: otherCount });

    box.innerHTML = chips.map(c => {
        const active = window.__statusFilter === c.key;
        return `<button type="button" onclick="window.__toggleStatusFilter('${c.key}')" title="${c.label} 학생만 보기"
            style="padding:5px 11px; border-radius:16px; cursor:pointer; font-size:13px; font-weight:bold; transition:0.15s;
            border:1px solid ${active ? c.color : 'transparent'}; background:${active ? c.color : c.bg}; color:${active ? '#fff' : c.color};
            ${c.n === 0 && !active ? 'opacity:0.45;' : ''}">${c.label} ${c.n}</button>`;
    }).join('');
};

window.__applyDashboardFilter = function() {
    const dash = document.getElementById('dashboard');
    if (!dash) return 0;
    const term = (window.__searchTerm || '').trim().toLowerCase();
    const sf = window.__statusFilter;
    const known = PERIOD_STATUS_CHIPS.map(c => c.key);
    let shown = 0, total = 0;
    const groupVisible = {};

    dash.querySelectorAll('.card[data-sid]').forEach(card => {
        total++;
        const name = (card.getAttribute('data-name') || '').toLowerCase();
        const seat = (card.getAttribute('data-seat') || '').toLowerCase();
        const st = card.getAttribute('data-status');
        const okTerm = !term || name.includes(term) || seat.includes(term);
        const okStatus = !sf || (sf === '__other' ? !known.includes(st) : st === sf);
        const ok = okTerm && okStatus;
        card.classList.toggle('dash-hidden', !ok);
        if (ok) {
            shown++;
            const g = Array.from(card.classList).find(c => c.indexOf('teacher-group-') === 0);
            if (g) groupVisible[g] = true;
        }
    });

    const filtering = !!(term || sf);
    dash.querySelectorAll('[data-group-header]').forEach(h => {
        h.classList.toggle('dash-hidden', filtering && !groupVisible[h.getAttribute('data-group-header')]);
    });

    const info = document.getElementById('dash-filter-info');
    if (info) {
        info.innerHTML = filtering
            ? `<b style="color:#2c3e50;">${shown}명</b> 표시 / 전체 ${total}명 <a href="javascript:void(0);" onclick="window.__clearDashFilter()" style="margin-left:6px; color:#e74c3c; font-weight:bold;">필터 해제 ✕</a>`
            : '';
    }
    return shown;
};

window.__showDashboardIfFolded = function() {
    const dash = document.getElementById('dashboard');
    if (dash && dash.style.display === 'none') window.__toggleDashboard();
};

window.__setDashSearch = function(value) {
    window.__searchTerm = value || '';
    if (window.__searchTerm.trim()) window.__showDashboardIfFolded();
    window.__applyDashboardFilter();
};

window.__dashSearchKey = function(e) {
    if (e.key === 'Escape') {
        e.preventDefault();
        e.target.value = '';
        window.__setDashSearch('');
        return;
    }
    if (e.key === 'Enter') {
        e.preventDefault();
        const visible = Array.from(document.querySelectorAll('#dashboard .card[data-sid]:not(.dash-hidden)'));
        if (visible.length === 1) visible[0].click();
    }
};

window.__toggleStatusFilter = function(key) {
    window.__statusFilter = (window.__statusFilter === key) ? null : key;
    if (window.__statusFilter) window.__showDashboardIfFolded();
    window.__renderPeriodSummary();
    window.__applyDashboardFilter();
};

window.__clearDashFilter = function() {
    window.__searchTerm = '';
    window.__statusFilter = null;
    const input = document.getElementById('dash-search');
    if (input) input.value = '';
    window.__renderPeriodSummary();
    window.__applyDashboardFilter();
};

// =========================================================
// 💡 [신규 기능] 현황판 자동 새로고침
// - 교시가 바뀔 때, 그리고 각 교시 시작 10분 뒤(출결 입력 반영용)에 한 번씩 자동 갱신
// - 날짜/교시를 직접 골라 과거·미래를 보는 중이면 갱신하지 않음
// - 접어둔 바둑판/알림판 상태와 스크롤 위치는 그대로 유지
// =========================================================
const AUTO_REFRESH_AFTER_START_MIN = 10;

window.__autoRefreshKey = function() {
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const p = getCurrentPeriod();
    const sched = PERIOD_SCHEDULE.find(x => x.p === p);
    let settled = 0;
    if (sched) {
        const [h, m] = sched.start.split(':').map(Number);
        const t = h * 60 + m + AUTO_REFRESH_AFTER_START_MIN;
        settled = hhmm >= `${pad(Math.floor(t / 60))}:${pad(t % 60)}` ? 1 : 0;
    }
    return `${today}|${p}|${settled}`;
};

window.__lastAutoRefreshKey = window.__autoRefreshKey();
window.__autoRefreshing = false;

window.__autoRefreshTick = async function() {
    if (!loggedInManager || window.__autoRefreshing) return;
    if (window.__viewDate || window.__viewPeriod) return; // 타임머신 조회 중
    if (document.hidden) return;                          // 탭이 안 보이면 다시 보일 때 갱신

    const key = window.__autoRefreshKey();
    if (key === window.__lastAutoRefreshKey) return;
    window.__lastAutoRefreshKey = key;

    const dash = document.getElementById('dashboard');
    const dashFolded = dash && dash.style.display === 'none';
    const alertContent = document.getElementById('smart-alert-content');
    const alertFolded = alertContent && alertContent.style.display === 'none';
    const scrollY = window.scrollY;
    const searchFocused = document.activeElement && document.activeElement.id === 'dash-search';

    window.__autoRefreshing = true;
    try {
        await init();
    } finally {
        window.__autoRefreshing = false;
    }

    if (dashFolded) {
        const btn = document.getElementById('dashboard-fold-btn');
        if (btn) { btn.innerText = '바둑판 펴기 ⬇'; btn.style.background = '#27ae60'; }
    }
    if (alertFolded) window.__toggleSmartAlert();
    if (searchFocused) {
        const input = document.getElementById('dash-search');
        if (input) { input.focus(); input.setSelectionRange(input.value.length, input.value.length); }
    }
    window.scrollTo(0, scrollY);
};

setInterval(window.__autoRefreshTick, 30 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) window.__autoRefreshTick(); });

// =========================================================
// 💡 [신규 기능] 지난 시험 대비 ▲▼ · 반 전체 성적 · 상담용 성적표 (2026-11-28)
// - 모두 이미 받아 둔 모의고사 성적(mock_scores)으로 계산, DB 변경 없음
// - 시험 순서는 __sortExamsInOrder 기준, 외부생은 [외부생 포함]일 때만
// =========================================================

// ---------- 공통: 직전 시험, ▲▼ 표시 ----------
window.__allExamLabelsInOrder = function() {
    const seen = {}, firstRows = [];
    (window.__allMockScores || []).forEach(r => { if (!seen[r.exam_label]) { seen[r.exam_label] = 1; firstRows.push(r); } });
    return window.__sortExamsInOrder(firstRows, window.__allMockScores).map(r => r.exam_label);
};
// 💡 비교 시험: 사용자가 고른 시험, 안 골랐으면 "같은 종류의 이전 시험"(없으면 바로 직전)
//    시험마다 난이도 · 응시 집단이 달라서 더프는 더프끼리, 평가원은 평가원끼리 비교하는 게 기본
window.__compareExam = null;
window.__defaultCompareLabel = function(examLabel, labelsInOrder) {
    const i = labelsInOrder.indexOf(examLabel);
    if (i <= 0) return null;
    const type = getExamType(examLabel);
    for (let j = i - 1; j >= 0; j--) if (getExamType(labelsInOrder[j]) === type) return labelsInOrder[j];
    return labelsInOrder[i - 1];
};
window.__compareLabelFor = function(examLabel, labelsInOrder) {
    const pick = window.__compareExam;
    if (pick && pick !== examLabel && labelsInOrder.includes(pick)) return pick;
    return window.__defaultCompareLabel(examLabel, labelsInOrder);
};
window.__prevExamScore = function(examLabel) {
    const arr = window.__currentStudentScores || [];
    const label = window.__compareLabelFor(examLabel, arr.map(s => s.exam_label));
    return label ? arr.find(s => s.exam_label === label) || null : null;
};
window.__setCompareExam = function(label) {
    window.__compareExam = label || null;
    if (typeof window.__renderGradeSummaryTable === 'function') window.__renderGradeSummaryTable();
    const ov = document.getElementById('class-overview-area');
    if (ov && ov.style.display === 'block') window.__renderClassOverview();
};
// 비교 시험 고르는 칸 (기준 시험 말고 다른 시험들, 처음 값 = 같은 종류 이전 시험)
window.__compareSelectHtml = function(examLabel, labelsInOrder, onchange) {
    const cur = window.__compareLabelFor(examLabel, labelsInOrder);
    const def = window.__defaultCompareLabel(examLabel, labelsInOrder);
    const others = labelsInOrder.filter(l => l !== examLabel);
    if (!others.length) return '';
    return `<select onchange="${onchange}" title="비교할 시험 (처음 값: 같은 종류의 이전 시험)" style="padding:3px 6px; border-radius:5px; border:1px solid #dee2e6; font-size:11px; font-weight:bold; color:#2c3e50; max-width:120px;">
        ${others.map(l => `<option value="${window.__esc(l)}" ${l === cur ? 'selected' : ''}>${window.__esc(l)}${l === def ? ' (기본)' : ''}</option>`).join('')}
    </select>`;
};
// 오르면 빨간 ▲, 내리면 파란 ▼ (등급처럼 숫자가 작을수록 좋은 건 lowerIsBetter)
window.__deltaHtml = function(cur, prev, lowerIsBetter) {
    const c = Number(cur), p = Number(prev);
    if (!c || !p) return '<span style="color:#bdc3c7;">-</span>';
    let d = Math.round((c - p) * 10) / 10;
    if (lowerIsBetter) d = -d;
    if (d === 0) return '<span style="color:#95a5a6;">± 0</span>';
    return d > 0 ? `<span style="color:#e74c3c; font-weight:900;">▲${Math.abs(d)}</span>` : `<span style="color:#2980b9; font-weight:900;">▼${Math.abs(d)}</span>`;
};
window.__pctSumOf = function(s) {
    if (!s) return 0;
    const k = Number(s.kor_exp_pct) || 0, m = Number(s.math_exp_pct) || 0, t1 = Number(s.tam1_exp_pct) || 0, t2 = Number(s.tam2_exp_pct) || 0;
    return Math.round((k + m + (t1 + t2) / 2) * 10) / 10;
};
window.__rawSumOf = function(s) {
    if (!s) return 0;
    return (Number(s.kor_raw_total) || 0) + (Number(s.math_raw_total) || 0) + (Number(s.tam1_raw) || 0) + (Number(s.tam2_raw) || 0);
};
// 성적 요약표 맨 아래 줄: 직전 시험 대비 (백분위, 영어 · 한국사는 등급)
window.__deltaRowHtml = function(score) {
    const prev = window.__prevExamScore(score && score.exam_label);
    const labels = (window.__currentStudentScores || []).map(s => s.exam_label);
    const sel = window.__compareSelectHtml(score && score.exam_label, labels, 'window.__setCompareExam(this.value)');
    if (!prev) return `<tr><td class="header-col" style="font-size:12px;">비교</td><td colspan="6" style="color:#bdc3c7; font-size:12px; font-weight:normal;">${sel ? sel + ' 비교할 시험을 골라 주세요' : '비교할 다른 시험이 없어요'}</td></tr>`;
    const sameTam = (a, b) => window.__sameSubj(a, b); // 💡 '생명1' · '생명과학I' 도 같은 과목
    const tamDelta = (n) => sameTam(score[`tam${n}_name`], prev[`tam${n}_name`])
        ? window.__deltaHtml(score[`tam${n}_exp_pct`], prev[`tam${n}_exp_pct`])
        : '<span style="color:#bdc3c7; font-size:11px;">과목 바뀜</span>';
    return `<tr style="background:#fbfcfd;">
        <td class="header-col" style="font-size:12px; line-height:1.3; padding-left:10px;">비교 시험 대비<br>${sel}</td>
        <td>${window.__deltaHtml(score.kor_exp_pct, prev.kor_exp_pct)}</td>
        <td>${window.__deltaHtml(score.math_exp_pct, prev.math_exp_pct)}</td>
        <td>${window.__deltaHtml(score.eng_grade, prev.eng_grade, true)}</td>
        <td>${window.__deltaHtml(score.extra_grade, prev.extra_grade, true)}</td>
        <td>${tamDelta(1)}</td>
        <td>${tamDelta(2)}</td>
    </tr>`;
};

// ---------- 성적 새로 불러오기 (새 시험을 올린 직후) ----------
window.__reloadGrades = function() {
    Object.keys(window.__mockCache).forEach(k => { window.__mockCache[k] = {}; });
    window.__studentNameMap = null;
    window.__susiMasterData = [];
    window.__ansListCache = null; window.__ansKeyCache = {}; window.__ansDistCache = {}; window.__ansMineCache = {}; window.__ansValsCache = {}; // 💡 답안 분포도 새로
    if (window.__currentStudent) window.__loadGradeTrend(window.__currentStudent);
};

// ---------- 반 전체 성적 한눈에 보기 ----------
window.__classOverview = { exam: null, group: null, sort: 'pct', mode: 'class', teacher: null, view: 'one', metric: 'pct', etypes: { '더프': true, '오메가': true, '전대실모': true, '평가원': true, '기타': true }, minCnt: 1, msort: 'avg' };
window.__toggleClassExamType = function(t) {
    const e = window.__classOverview.etypes;
    e[t] = !e[t];
    window.__renderClassOverview();
}; // mode: class(성적 반) / teacher(담임 반, 명렬 기준)
window.__studentNameMap = null;
window.__loadStudentNames = async function() {
    if (window.__studentNameMap) return window.__studentNameMap;
    const r = await window.__fetchAllPages(opts => _supabase.from('student').select('student_id,name,seat_no,teacher_name,class_name', opts).order('student_id', { ascending: true }), 'student(이름)');
    const m = {};
    (r.data || []).forEach(s => { m[String(s.student_id).trim()] = s; });
    if (!r.error) window.__studentNameMap = m; // 실패하면 다음에 다시 시도
    return m;
};
window.__openClassOverview = function() {
    const area = document.getElementById('class-overview-area');
    if (!area) return;
    if (area.style.display === 'block') { area.style.display = 'none'; return; }
    const my = (window.__currentStudentScores || []).find(s => s.exam_label === window.__currentSummaryExam) || {};
    window.__classOverview.exam = window.__currentSummaryExam;
    window.__classOverview.group = window.__normGroup(my.class_group) || '전체';
    window.__classOverview.teacher = (window.__currentStudent && window.__currentStudent.teacher) || null;
    area.style.display = 'block';
    window.__renderClassOverview();
};
window.__setClassOverview = function(key, val) {
    window.__classOverview[key] = val;
    window.__renderClassOverview();
};
window.__openStudentFromOverview = function(sid) {
    const s = (window.__studentNameMap || {})[sid];
    if (!s) return;
    window.__loadStudentDetail({ seat: s.seat_no, studentId: s.student_id, name: s.name, teacher: s.teacher_name, className: s.class_name });
};
window.__renderClassOverview = async function() {
    const area = document.getElementById('class-overview-area');
    if (!area) return;
    const st = window.__classOverview;
    area.innerHTML = '<div style="text-align:center; padding:25px; color:#3498db; font-weight:bold;">⏳ 반 성적을 모으는 중...</div>';
    let names;
    try { names = await window.__loadStudentNames(); } catch (e) { names = {}; }
    if (area.style.display !== 'block') return;

    const exams = window.__allExamLabelsInOrder();
    if (st.view === 'all') { area.innerHTML = window.__classMonthlyHtml(names, exams); return; } // 💡 전체 월 보기
    if (!exams.includes(st.exam)) st.exam = exams[exams.length - 1];
    const prevExam = window.__compareLabelFor(st.exam, exams);
    const pool = window.__examPool(st.exam);
    const groups = Array.from(new Set(pool.map(s => window.__normGroup(s.class_group)).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ko'));
    if (st.group !== '전체' && !groups.includes(st.group)) st.group = '전체';
    // 담임 반: 명렬(student)의 담임으로 묶음 (지금 명렬에 있는 학생만)
    const teacherOf = (s) => { const i = names[String(s.student_id).trim()]; return i && i.teacher_name ? String(i.teacher_name).trim() : ''; };
    const teachers = Array.from(new Set(pool.map(teacherOf).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'ko'));
    if (st.mode === 'teacher' && !teachers.includes(st.teacher)) st.teacher = teachers[0] || null;
    const rows = st.mode === 'teacher'
        ? pool.filter(s => teacherOf(s) === st.teacher)
        : pool.filter(s => st.group === '전체' || window.__normGroup(s.class_group) === st.group);

    const prevMap = {};
    if (prevExam) window.__examPool(prevExam).forEach(s => { prevMap[String(s.student_id).trim()] = s; });
    const mySid = String((window.__currentStudent || {}).studentId || '').trim();

    const list = rows.map(s => {
        const sid = String(s.student_id).trim();
        const info = names[sid];
        const prev = prevMap[sid];
        const pct = window.__pctSumOf(s), raw = window.__rawSumOf(s);
        const prevPct = prev ? window.__pctSumOf(prev) : 0;
        return { s, sid, info, pct, raw, diff: (pct && prevPct) ? Math.round((pct - prevPct) * 10) / 10 : null, prevPct };
    }).filter(x => x.pct > 0 || x.raw > 0);

    const tamAvg = (s) => { const t1 = Number(s.tam1_exp_pct) || 0, t2 = Number(s.tam2_exp_pct) || 0; return (t1 && t2) ? (t1 + t2) / 2 : (t1 || t2); };
    const sorters = {
        pct: (a, b) => b.pct - a.pct,
        raw: (a, b) => b.raw - a.raw,
        diff: (a, b) => (b.diff == null ? -999 : b.diff) - (a.diff == null ? -999 : a.diff),
        kor: (a, b) => (Number(b.s.kor_exp_pct) || 0) - (Number(a.s.kor_exp_pct) || 0),
        math: (a, b) => (Number(b.s.math_exp_pct) || 0) - (Number(a.s.math_exp_pct) || 0),
        tam: (a, b) => tamAvg(b.s) - tamAvg(a.s),
        eng: (a, b) => (Number(a.s.eng_grade) || 99) - (Number(b.s.eng_grade) || 99),
        name: (a, b) => String((a.info && a.info.name) || 'ㅎ' + a.sid).localeCompare(String((b.info && b.info.name) || 'ㅎ' + b.sid), 'ko')
    };
    // 등수는 항상 백분위 합 기준 (같은 점수는 같은 등수)
    const byPct = list.slice().sort(sorters.pct);
    const rankOf = {};
    byPct.forEach((x, i) => { rankOf[x.sid] = (i > 0 && x.pct === byPct[i - 1].pct) ? rankOf[byPct[i - 1].sid] : i + 1; });
    list.sort(sorters[st.sort] || sorters.pct);

    const n = list.length;
    const avg = n ? Math.round(list.reduce((a, x) => a + x.pct, 0) / n * 10) / 10 : 0;
    const cutIdx = Math.max(0, Math.ceil(n * window.__cutoffPercent / 100) - 1);
    const cut = n ? byPct[Math.min(cutIdx, n - 1)].pct : 0;
    const up = list.filter(x => x.diff > 0).length, down = list.filter(x => x.diff < 0).length;

    const opt = (v, cur, label) => `<option value="${window.__esc(v)}" ${v === cur ? 'selected' : ''}>${window.__esc(label || v)}</option>`;
    const cell = (v) => (Number(v) ? window.__esc(v) : '<span style="color:#dfe6e9;">-</span>');
    const nameCell = (x) => {
        if (x.info) return `<a href="javascript:void(0);" onclick="window.__openStudentFromOverview('${window.__esc(x.sid)}')" style="color:#2c3e50; font-weight:bold; text-decoration:none;">${window.__esc(x.info.name)}</a> <span style="color:#95a5a6; font-size:11px;">${window.__esc(x.info.seat_no || '')}</span>`;
        return `<span style="color:#95a5a6;">${window.__normGroup(x.s.class_group) === '외부생' ? '외부생' : '명렬 없음'} · ${window.__esc(x.sid.slice(-4))}</span>`;
    };

    area.innerHTML = `
    <div style="border:1px solid #dee2e6; border-radius:10px; padding:16px; background:#fcfdfe;">
        <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin-bottom:12px;">
            <b style="color:#2c3e50; font-size:15px;">👥 반 전체 성적</b>
            ${window.__classViewToggleHtml('one')}
            <select onchange="window.__setClassOverview('exam', this.value)" style="padding:6px 10px; border-radius:6px; border:1px solid #dee2e6; font-weight:bold;">${exams.map(e => opt(e, st.exam)).join('')}</select>
            <select onchange="window.__setClassOverview('mode', this.value)" style="padding:6px 10px; border-radius:6px; border:1px solid #dee2e6;">${opt('class', st.mode, '성적 반 기준')}${opt('teacher', st.mode, '담임 반 기준')}</select>
            ${st.mode === 'teacher'
                ? `<select onchange="window.__setClassOverview('teacher', this.value)" style="padding:6px 10px; border-radius:6px; border:1px solid #dee2e6; font-weight:bold;">${teachers.map(t => opt(t, st.teacher, t + ' 선생님')).join('')}</select>`
                : `<select onchange="window.__setClassOverview('group', this.value)" style="padding:6px 10px; border-radius:6px; border:1px solid #dee2e6; font-weight:bold;">${opt('전체', st.group, '전체 반')}${groups.map(g => opt(g, st.group)).join('')}</select>`}
            <select onchange="window.__setClassOverview('sort', this.value)" style="padding:6px 10px; border-radius:6px; border:1px solid #dee2e6;">
                ${opt('pct', st.sort, '백분위 합 순')}${opt('raw', st.sort, '원점수 합 순')}${opt('kor', st.sort, '국어 순')}${opt('math', st.sort, '수학 순')}${opt('tam', st.sort, '탐구(평균) 순')}${opt('eng', st.sort, '영어 등급 순')}${opt('diff', st.sort, '많이 오른 순')}${opt('name', st.sort, '이름순')}
            </select>
            <span style="font-size:12px; color:${window.__includeExternal ? '#e67e22' : '#27ae60'}; font-weight:bold;">${window.__includeExternal ? '외부생 포함' : '원생만'}</span>
            <button onclick="window.__openClassOverview()" style="margin-left:auto; background:none; border:none; color:#e74c3c; font-weight:bold; cursor:pointer;">닫기 ✖</button>
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:12px; font-size:13px;">
            <span style="background:#fff; border:1px solid #ecf0f1; border-radius:8px; padding:6px 12px;">인원 <b>${n}</b>명</span>
            <span style="background:#fff; border:1px solid #ecf0f1; border-radius:8px; padding:6px 12px;">평균 백분위 합 <b>${avg}</b></span>
            <span style="background:#fff; border:1px solid #ecf0f1; border-radius:8px; padding:6px 12px;">상위 ${window.__cutoffPercent}% 선 <b>${cut}</b></span>
            ${prevExam ? `<span style="background:#fff; border:1px solid #ecf0f1; border-radius:8px; padding:6px 12px;">${window.__compareSelectHtml(st.exam, exams, 'window.__setCompareExam(this.value)')} 대비 <b style="color:#e74c3c;">▲${up}</b>명 · <b style="color:#2980b9;">▼${down}</b>명</span>` : ''}
        </div>
        ${n === 0 ? '<div style="text-align:center; padding:25px; color:#95a5a6;">이 시험 · 반의 성적이 없어요.</div>' : `
        <div style="overflow-x:auto; max-height:520px; overflow-y:auto; border:1px solid #ecf0f1; border-radius:8px;">
            <table style="width:100%; border-collapse:collapse; font-size:13px; min-width:720px; background:#fff;">
                <thead><tr style="position:sticky; top:0; background:#f4f6f7; color:#7f8c8d;">
                    <th style="padding:8px;">등수</th><th style="padding:8px; text-align:left;">이름</th><th>반</th>
                    <th>국어</th><th>수학</th><th>탐구1</th><th>탐구2</th><th>영어</th>
                    <th>백분위 합</th><th>원점수 합</th><th>${prevExam ? window.__esc(prevExam) + ' 대비' : '비교'}</th>
                </tr></thead>
                <tbody>
                ${list.map(x => {
                    const mine = x.sid === mySid;
                    const above = x.pct >= cut && x.pct > 0;
                    return `<tr style="border-top:1px solid #f1f2f6; ${mine ? 'background:#fff8e1; outline:2px solid #f1c40f;' : ''}">
                        <td style="padding:7px; text-align:center; font-weight:bold; color:${above ? '#27ae60' : '#7f8c8d'};">${rankOf[x.sid]}</td>
                        <td style="padding:7px; white-space:nowrap;">${nameCell(x)}</td>
                        <td style="text-align:center; color:#7f8c8d; font-size:12px;">${window.__esc(window.__normGroup(x.s.class_group) || '-')}</td>
                        <td style="text-align:center;">${cell(x.s.kor_exp_pct)}</td>
                        <td style="text-align:center;">${cell(x.s.math_exp_pct)}</td>
                        <td style="text-align:center;">${cell(x.s.tam1_exp_pct)}</td>
                        <td style="text-align:center;">${cell(x.s.tam2_exp_pct)}</td>
                        <td style="text-align:center;">${Number(x.s.eng_grade) ? window.__esc(x.s.eng_grade) + '등급' : '-'}</td>
                        <td style="text-align:center; font-weight:900; color:#2c3e50;">${x.pct || '-'}</td>
                        <td style="text-align:center; color:#7f8c8d;">${x.raw || '-'}</td>
                        <td style="text-align:center;">${x.diff == null ? '<span style="color:#dfe6e9;">-</span>' : window.__deltaHtml(x.pct, x.prevPct)}</td>
                    </tr>`;
                }).join('')}
                </tbody>
            </table>
        </div>
        <div style="font-size:11px; color:#95a5a6; margin-top:8px;">백분위 합 = 국어 + 수학 + 탐구 두 과목 평균 (등수도 이 기준). 초록 등수 = 상위 ${window.__cutoffPercent}% 안. 노란 줄 = 지금 보고 있는 학생. 이름을 누르면 그 학생 상세가 열려요.</div>`}
    </div>`;
};

// ---------- 상담용 성적표 1장 (인쇄 / PDF 저장) ----------
(function injectCounselReportStyle() {
    if (document.getElementById('counsel-report-style')) return;
    const st = document.createElement('style');
    st.id = 'counsel-report-style';
    st.textContent = `
#counsel-report { position:fixed; inset:0; z-index:9999; background:rgba(30,39,46,0.55); overflow:auto; padding:20px 10px; }
#counsel-report .cr-tools { max-width:794px; margin:0 auto 10px; display:flex; gap:8px; justify-content:flex-end; flex-wrap:wrap; }
#counsel-report .cr-tools button { border:none; border-radius:8px; padding:10px 16px; font-weight:bold; cursor:pointer; font-size:14px; }
#counsel-report .cr-page { max-width:794px; margin:0 auto; background:#fff; color:#2c3e50; padding:34px 38px; box-shadow:0 10px 30px rgba(0,0,0,0.25); font-size:12px; line-height:1.5; }
#counsel-report h1 { font-size:20px; margin:0; }
#counsel-report h3 { font-size:13px; margin:16px 0 6px; padding-bottom:4px; border-bottom:2px solid #2c3e50; }
#counsel-report table { width:100%; border-collapse:collapse; }
#counsel-report .cr-score th, #counsel-report .cr-score td { border:1px solid #dfe6e9; padding:5px 4px; text-align:center; }
#counsel-report .cr-score th { background:#f4f6f7; }
#counsel-report .cr-score td:first-child { background:#f9fafb; font-weight:bold; }
#counsel-report .cr-grid { display:grid; grid-template-columns:1fr 1fr; gap:14px; }
#counsel-report .cr-box { border:1px solid #dfe6e9; border-radius:6px; padding:8px 10px; }
#counsel-report .cr-bar { height:6px; background:#ecf0f1; border-radius:3px; overflow:hidden; margin-top:2px; }
#counsel-report .cr-bar > div { height:100%; }
#counsel-report .cr-memo { border:1px solid #dfe6e9; border-radius:6px; height:70px; background:repeating-linear-gradient(#fff 0 22px, #ecf0f1 22px 23px); }
@media (max-width: 640px) { #counsel-report .cr-page { padding:18px 14px; } #counsel-report .cr-grid { grid-template-columns:1fr; } }
@page { size: A4; margin: 10mm; }
@media print {
  body.printing-report { padding:0 !important; background:#fff !important; }
  body.printing-report > *:not(#counsel-report) { display:none !important; }
  body.printing-report #counsel-report { position:static; background:none; padding:0; overflow:visible; }
  body.printing-report #counsel-report .cr-tools { display:none !important; }
  body.printing-report #counsel-report .cr-page { box-shadow:none; max-width:none; padding:0; }
  #counsel-report * { -webkit-print-color-adjust:exact; print-color-adjust:exact; }
}`;
    (document.head || document.body).appendChild(st);
})();

window.__closeCounselReport = function() {
    const el = document.getElementById('counsel-report');
    if (el) el.remove();
    document.body.style.overflow = '';
};
window.__printCounselReport = function() {
    document.body.classList.add('printing-report');
    const done = () => { document.body.classList.remove('printing-report'); window.removeEventListener('afterprint', done); };
    window.addEventListener('afterprint', done);
    try { window.print(); } catch (e) { /* 인쇄가 막힌 화면 */ }
    setTimeout(done, 1500);
};

window.__openCounselReport = function() {
    const scores = window.__currentStudentScores || [];
    const exam = window.__currentSummaryExam;
    const score = scores.find(s => s.exam_label === exam);
    if (!score) return;
    const stu = window.__currentStudent || {};
    const esc = window.__esc;
    const prev = window.__prevExamScore(exam);
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const printedAt = `${now.getFullYear()}.${pad(now.getMonth() + 1)}.${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const v = (x) => (x === null || x === undefined || x === '' || Number(x) === 0) ? '-' : esc(x);

    // 등수 (성적 추이에서 계산해 둔 값, 같은 시험일 때만)
    const R = (window.__lastRanks && window.__lastRanks.exam === exam) ? window.__lastRanks : null;
    const rk = (pair) => (pair && pair[0] !== '-' && pair[1]) ? `<b>${pair[0]}</b> / ${pair[1]}명` : '-';

    // 취약 단원: 과목마다 정답률 낮은 단원 3개
    const radar = window.__radarStats || {};
    const weakHtml = Object.keys(radar).map(subj => {
        const units = Object.entries(radar[subj].units || {})
            .filter(([u, d]) => d.total > 0 && u !== '분류없음' && u !== '기타')
            .map(([u, d]) => ({ u, rate: Math.round(d.o / d.total * 100), o: d.o, t: d.total }))
            .sort((a, b) => a.rate - b.rate).slice(0, 3);
        if (!units.length) return '';
        const col = r => r >= 80 ? '#27ae60' : r >= 50 ? '#d68910' : '#c0392b';
        return `<div style="margin-bottom:5px;"><b>${esc(subj)}</b> · ${units.map(x => `${x.u} <b style="color:${col(x.rate)};">${x.rate}%</b><span style="color:#95a5a6; font-size:10px;">(${x.o}/${x.t})</span>`).join(' · ')}</div>`;
    }).join('') || '<div style="color:#95a5a6;">정오표 분석 자료가 없어요.</div>';

    // 틀린 문항 번호
    const er = (window.__lastMyErrata && window.__lastMyErrata.exam === exam) ? window.__lastMyErrata.rows : [];
    const wrongHtml = er.map(row => {
        const wrong = [];
        for (let i = 1; i <= 45; i++) { const ox = String(row['q' + i] || '').trim(); if (['X', 'x', '×'].includes(ox)) wrong.push(i); }
        return `<div style="margin-bottom:4px;"><b>${esc(row.subject)}</b> <span style="color:#7f8c8d;">(${wrong.length}개)</span><br><span style="color:#c0392b;">${wrong.length ? wrong.join(', ') : '없음'}</span></div>`;
    }).join('') || '<div style="color:#95a5a6;">정오표 자료가 없어요.</div>';

    // 성적 추이 (기준 시험까지)
    const upto = scores.slice(0, scores.indexOf(score) + 1);

    const html = `
    <div class="cr-tools">
        <button onclick="window.__printCounselReport()" style="background:#2c3e50; color:#fff;">🖨️ 인쇄 / PDF로 저장</button>
        <button onclick="window.__closeCounselReport()" style="background:#fff; color:#2c3e50;">닫기 ✖</button>
    </div>
    <div class="cr-page">
        <div style="display:flex; justify-content:space-between; align-items:flex-end; border-bottom:3px solid #2c3e50; padding-bottom:8px;">
            <div><div style="font-size:11px; color:#7f8c8d;">모의고사 상담 성적표</div><h1>${esc(stu.name || '')}</h1></div>
            <div style="text-align:right; font-size:11px; color:#7f8c8d;">
                좌석 ${esc(stu.seat || '-')} · 반 ${esc(window.__normGroup(score.class_group) || stu.className || '-')} · 담임 ${esc(stu.teacher || '-')}<br>
                기준 시험 <b style="color:#2c3e50;">${esc(exam)}</b> · 출력 ${printedAt}
            </div>
        </div>

        <h3>성적</h3>
        <table class="cr-score">
            <tr><th style="width:15%;"></th><th>국어</th><th>수학</th><th>영어</th><th>한국사</th><th>탐구1</th><th>탐구2</th></tr>
            <tr><td>선택</td><td>${v(score.kor_choice)}</td><td>${v(score.math_choice)}</td><td>-</td><td>-</td><td>${v(score.tam1_name)}</td><td>${v(score.tam2_name)}</td></tr>
            <tr><td>원점수</td><td>${v(score.kor_raw_total)}</td><td>${v(score.math_raw_total)}</td><td>${v(score.eng_raw)}</td><td>${v(score.extra_raw)}</td><td>${v(score.tam1_raw)}</td><td>${v(score.tam2_raw)}</td></tr>
            <tr><td>표준점수</td><td>${v(score.kor_exp_std)}</td><td>${v(score.math_exp_std)}</td><td>-</td><td>-</td><td>${v(score.tam1_exp_std)}</td><td>${v(score.tam2_exp_std)}</td></tr>
            <tr><td>백분위</td><td><b>${v(score.kor_exp_pct)}</b></td><td><b>${v(score.math_exp_pct)}</b></td><td>-</td><td>-</td><td><b>${v(score.tam1_exp_pct)}</b></td><td><b>${v(score.tam2_exp_pct)}</b></td></tr>
            <tr><td>등급</td><td>${v(score.kor_exp_grade)}</td><td>${v(score.math_exp_grade)}</td><td><b>${v(score.eng_grade)}</b></td><td>${v(score.extra_grade)}</td><td>${v(score.tam1_exp_grade)}</td><td>${v(score.tam2_exp_grade)}</td></tr>
            ${prev ? `<tr><td style="font-size:10px;">${esc(prev.exam_label)}<br><span style="font-weight:normal; color:#7f8c8d;">대비</span></td>
                <td>${window.__deltaHtml(score.kor_exp_pct, prev.kor_exp_pct)}</td><td>${window.__deltaHtml(score.math_exp_pct, prev.math_exp_pct)}</td>
                <td>${window.__deltaHtml(score.eng_grade, prev.eng_grade, true)}</td><td>${window.__deltaHtml(score.extra_grade, prev.extra_grade, true)}</td>
                <td>${window.__deltaHtml(score.tam1_exp_pct, prev.tam1_exp_pct)}</td><td>${window.__deltaHtml(score.tam2_exp_pct, prev.tam2_exp_pct)}</td></tr>` : ''}
        </table>
        <div style="display:flex; flex-wrap:wrap; gap:6px 18px; margin-top:6px; font-size:12px;">
            <span>백분위 합(국+수+탐평균) <b>${window.__pctSumOf(score)}</b>${prev ? ' ' + window.__deltaHtml(window.__pctSumOf(score), window.__pctSumOf(prev)) : ''}</span>
            ${R ? `<span>전체 등수 ${rk(R.pctTotal)}</span><span>반(${esc(R.group)}) 등수 ${rk(R.pctClass)}</span><span style="color:#7f8c8d;">${R.external ? '외부생 포함' : '원생 기준'}</span>` : ''}
        </div>

        <h3>성적 추이 (백분위)</h3>
        <div style="position:relative; height:170px;"><canvas id="cr-chart"></canvas><img id="cr-chart-img" alt="" style="display:none; width:100%; height:170px; object-fit:contain;"></div>

        <div class="cr-grid">
            <div><h3>취약 단원 (정답률 낮은 순)</h3><div class="cr-box">${weakHtml}</div></div>
            <div><h3>틀린 문항</h3><div class="cr-box">${wrongHtml}</div></div>
        </div>

        <h3>상담 메모</h3>
        <div class="cr-memo"></div>
        <div style="margin-top:8px; font-size:10px; color:#95a5a6; text-align:right;">학생 개인정보가 담긴 문서예요. 상담 후 학생 · 학부모에게만 전달하고, 남은 출력물은 파기해 주세요.</div>
    </div>`;

    window.__closeCounselReport();
    const wrap = document.createElement('div');
    wrap.id = 'counsel-report';
    wrap.innerHTML = html;
    wrap.addEventListener('click', e => { if (e.target === wrap) window.__closeCounselReport(); });
    document.body.appendChild(wrap);
    document.body.style.overflow = 'hidden';

    // 그래프: 그린 뒤 그림 파일로 바꿔서 인쇄에서도 그대로 나오게
    try {
        const ctx = document.getElementById('cr-chart');
        const series = [['국어', 'kor_exp_pct', '#3498db'], ['수학', 'math_exp_pct', '#e74c3c'], ['탐구1', 'tam1_exp_pct', '#27ae60'], ['탐구2', 'tam2_exp_pct', '#f39c12']];
        const chart = new Chart(ctx, {
            type: 'line',
            data: { labels: upto.map(s => s.exam_label), datasets: series.map(([l, k, c]) => ({ label: l, data: upto.map(s => Number(s[k]) || null), borderColor: c, backgroundColor: c, borderWidth: 2, pointRadius: 3, tension: 0.1 })) },
            options: { animation: false, responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { boxWidth: 10, font: { size: 10 } } } },
                scales: { y: { min: 0, max: 100, ticks: { stepSize: 20, font: { size: 10 } } }, x: { ticks: { font: { size: 10 } } } } }
        });
        const img = document.getElementById('cr-chart-img');
        img.src = chart.toBase64Image();
        img.style.display = 'block';
        chart.destroy();
        ctx.style.display = 'none';
    } catch (e) { console.warn('성적표 그래프 오류:', e); }
};

// ---------- 반 전체 성적: 전체 월 보기 (학생 × 시험 표) ----------
// - 숫자는 한 번에 하나 (백분위 합 / 반 등수 / 국어 / 수학 / 탐구 평균 / 영어 등급), 원점수는 안 씀 (시험마다 난이도가 달라서)
// - 시험 종류를 고를 수 있음 (섞이면 오르내림이 시험 차이 때문일 수 있음)
// - 평균은 본 시험만, 4회 이상이면 최고 · 최저 빼고 (정시 시뮬레이션 누적 평균과 같은 방식). 안 본 시험은 빈칸
window.__classViewToggleHtml = function(view) {
    const b = (v, label) => `<button onclick="window.__setClassOverview('view', '${v}')" style="border:none; padding:6px 12px; border-radius:6px; font-size:12px; font-weight:bold; cursor:pointer; ${view === v ? 'background:#2c3e50; color:#fff;' : 'background:transparent; color:#7f8c8d;'}">${label}</button>`;
    return `<span style="display:inline-flex; gap:3px; background:#eef1f3; padding:3px; border-radius:8px;">${b('one', '시험 하나')}${b('all', '전체 월')}</span>`;
};
window.__classMonthlyHtml = function(names, allExams) {
    const st = window.__classOverview;
    const esc = window.__esc;
    st.metric = st.metric || 'pct';
    const ET = st.etypes;
    const exams = allExams.filter(e => ET[getExamType(e)] !== false); // 💡 켜 둔 시험 종류만 (처음엔 모두 켜짐)
    const lowerBetter = st.metric === 'rank' || st.metric === 'eng';
    const teacherOf = (sid) => { const i = names[sid]; return i && i.teacher_name ? String(i.teacher_name).trim() : ''; };

    // 시험마다 이 반(또는 담임 반) 학생들
    const byExam = {};
    const groupSet = new Set(), teacherSet = new Set();
    exams.forEach(ex => {
        byExam[ex] = window.__examPool(ex);
        byExam[ex].forEach(s => { const g = window.__normGroup(s.class_group); if (g) groupSet.add(g); const t = teacherOf(String(s.student_id).trim()); if (t) teacherSet.add(t); });
    });
    const groups = Array.from(groupSet).sort((a, b) => a.localeCompare(b, 'ko'));
    const teachers = Array.from(teacherSet).sort((a, b) => a.localeCompare(b, 'ko'));
    if (st.mode === 'teacher' && !teachers.includes(st.teacher)) st.teacher = teachers[0] || null;
    if (st.mode !== 'teacher' && st.group !== '전체' && !groups.includes(st.group)) st.group = '전체';
    const inSel = (s) => st.mode === 'teacher' ? teacherOf(String(s.student_id).trim()) === st.teacher
        : (st.group === '전체' || window.__normGroup(s.class_group) === st.group);

    const tamAvg = (s) => { const t1 = Number(s.tam1_exp_pct) || 0, t2 = Number(s.tam2_exp_pct) || 0; return (t1 && t2) ? (t1 + t2) / 2 : (t1 || t2); };
    const valueOf = (s) => {
        if (st.metric === 'pct') return window.__pctSumOf(s);
        if (st.metric === 'kor') return Number(s.kor_exp_pct) || 0;
        if (st.metric === 'math') return Number(s.math_exp_pct) || 0;
        if (st.metric === 'tam') return tamAvg(s);
        if (st.metric === 'eng') return Number(s.eng_grade) || 0;
        return 0;
    };
    // 학생별 시험별 값 (반 등수는 그 시험에서 같은 반끼리 백분위 합 순)
    const table = {}; // sid -> { ex: value }
    const lastGroup = {};
    exams.forEach(ex => {
        const rows = byExam[ex].filter(inSel);
        let rankMap = null;
        if (st.metric === 'rank') {
            const sorted = rows.map(s => ({ sid: String(s.student_id).trim(), v: window.__pctSumOf(s) })).filter(x => x.v > 0).sort((a, b) => b.v - a.v);
            rankMap = {};
            sorted.forEach((x, i) => { rankMap[x.sid] = (i > 0 && x.v === sorted[i - 1].v) ? rankMap[sorted[i - 1].sid] : i + 1; });
        }
        rows.forEach(s => {
            const sid = String(s.student_id).trim();
            const v = rankMap ? (rankMap[sid] || 0) : valueOf(s);
            if (!v) return;
            (table[sid] = table[sid] || {})[ex] = Math.round(v * 10) / 10;
            lastGroup[sid] = window.__normGroup(s.class_group);
        });
    });
    const trimmedAvg = (arr) => {
        const a = arr.slice().sort((x, y) => x - y);
        if (a.length >= 4) { a.pop(); a.shift(); }
        return a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length * 10) / 10 : 0;
    };
    const mySid = String((window.__currentStudent || {}).studentId || '').trim();
    st.minCnt = Number(st.minCnt) || 1;
    let list = Object.keys(table).map(sid => {
        const vals = exams.map(ex => table[sid][ex]).filter(v => v);
        const last = vals[vals.length - 1], prev = vals[vals.length - 2];
        let trend = (last != null && prev != null) ? Math.round((last - prev) * 10) / 10 : null;
        if (trend != null && lowerBetter) trend = -trend;
        return { sid, info: names[sid], vals: table[sid], cnt: vals.length, avg: trimmedAvg(vals), trend, last, prev };
    });
    list = list.filter(x => x.cnt >= st.minCnt); // 💡 [응시 횟수] N회 이상만 (처음엔 모두)
    const nameOf = (x) => (x.info && x.info.name) || ('ㅎ' + x.sid);
    const sorters = {
        avg: (a, b) => lowerBetter ? a.avg - b.avg : b.avg - a.avg,
        trend: (a, b) => (b.trend == null ? -999 : b.trend) - (a.trend == null ? -999 : a.trend),
        fall: (a, b) => (a.trend == null ? 999 : a.trend) - (b.trend == null ? 999 : b.trend),
        name: (a, b) => nameOf(a).localeCompare(nameOf(b), 'ko')
    };
    st.msort = st.msort || 'avg';
    list.sort(sorters[st.msort] || sorters.avg);

    const opt = (v, cur, label) => `<option value="${esc(v)}" ${v === cur ? 'selected' : ''}>${esc(label || v)}</option>`;
    const selSty = 'padding:6px 10px; border-radius:6px; border:1px solid #dee2e6;';
    const metricLabel = { pct: '백분위 합', rank: '반 등수', kor: '국어 백분위', math: '수학 백분위', tam: '탐구 평균 백분위', eng: '영어 등급' }[st.metric];
    const shortEx = (e) => esc(String(e).replace('전대실모', '실모'));
    // 값 색: 그 시험 반 평균보다 높으면 초록, 낮으면 빨강 (등수 · 등급은 반대)
    const examAvg = {};
    exams.forEach(ex => { const vs = list.map(x => x.vals[ex]).filter(v => v); examAvg[ex] = vs.length ? vs.reduce((a, b) => a + b, 0) / vs.length : 0; });
    const tone = (ex, v) => {
        if (!v || !examAvg[ex]) return '#2c3e50';
        const better = lowerBetter ? v < examAvg[ex] : v > examAvg[ex];
        return better ? '#1e8449' : '#c0392b';
    };
    const nameCell = (x) => x.info
        ? `<a href="javascript:void(0);" onclick="window.__openStudentFromOverview('${esc(x.sid)}')" style="color:#2c3e50; font-weight:bold; text-decoration:none;">${esc(x.info.name)}</a> <span style="color:#95a5a6; font-size:10px;">${esc(lastGroup[x.sid] || '')}</span>`
        : `<span style="color:#95a5a6;">${lastGroup[x.sid] === '외부생' ? '외부생' : '명렬 없음'} · ${esc(x.sid.slice(-4))}</span>`;
    const up = list.filter(x => x.trend > 0).length, down = list.filter(x => x.trend < 0).length;
    const stickyTh = 'position:sticky; left:0; z-index:2; background:#f4f6f7;';

    return `
    <div style="border:1px solid #dee2e6; border-radius:10px; padding:16px; background:#fcfdfe;">
        <div style="display:flex; flex-wrap:wrap; align-items:center; gap:8px; margin-bottom:12px;">
            <b style="color:#2c3e50; font-size:15px;">👥 반 전체 성적</b>
            ${window.__classViewToggleHtml('all')}
            <select onchange="window.__setClassOverview('mode', this.value)" style="${selSty}">${opt('class', st.mode, '성적 반 기준')}${opt('teacher', st.mode, '담임 반 기준')}</select>
            ${st.mode === 'teacher'
                ? `<select onchange="window.__setClassOverview('teacher', this.value)" style="${selSty} font-weight:bold;">${teachers.map(t => opt(t, st.teacher, t + ' 선생님')).join('')}</select>`
                : `<select onchange="window.__setClassOverview('group', this.value)" style="${selSty} font-weight:bold;">${opt('전체', st.group, '전체 반')}${groups.map(g => opt(g, st.group)).join('')}</select>`}
            <select onchange="window.__setClassOverview('metric', this.value)" style="${selSty} font-weight:bold;">${opt('pct', st.metric, '백분위 합')}${opt('rank', st.metric, '반 등수')}${opt('kor', st.metric, '국어 백분위')}${opt('math', st.metric, '수학 백분위')}${opt('tam', st.metric, '탐구 평균 백분위')}${opt('eng', st.metric, '영어 등급')}</select>
            <select onchange="window.__setClassOverview('minCnt', this.value)" title="본 시험 수가 적은 학생은 평균이 한두 번 결과로 정해져요" style="${selSty}">${opt('1', String(st.minCnt), '응시 횟수: 모두')}${opt('2', String(st.minCnt), '2회 이상')}${opt('3', String(st.minCnt), '3회 이상')}${opt('4', String(st.minCnt), '4회 이상')}</select>
            <select onchange="window.__setClassOverview('msort', this.value)" style="${selSty}">${opt('avg', st.msort, '평균 좋은 순')}${opt('trend', st.msort, '최근 많이 오른 순')}${opt('fall', st.msort, '최근 많이 내린 순')}${opt('name', st.msort, '이름순')}</select>
            <span style="font-size:12px; color:${window.__includeExternal ? '#e67e22' : '#27ae60'}; font-weight:bold;">${window.__includeExternal ? '외부생 포함' : '원생만'}</span>
            <button onclick="window.__openClassOverview()" style="margin-left:auto; background:none; border:none; color:#e74c3c; font-weight:bold; cursor:pointer;">닫기 ✖</button>
        </div>
        <div style="display:flex; flex-wrap:wrap; align-items:center; gap:5px; margin-bottom:10px;">
            <span style="font-size:12px; font-weight:bold; color:#7f8c8d; margin-right:3px;">📋 시험 선택</span>
            ${['더프', '오메가', '전대실모', '평가원', '기타'].map(t => {
                const on = ET[t] !== false;
                const c = { '더프': '#34495e', '오메가': '#e67e22', '전대실모': '#27ae60', '평가원': '#2980b9', '기타': '#7f8c8d' }[t];
                const n = allExams.filter(e => getExamType(e) === t).length;
                return `<button onclick="window.__toggleClassExamType('${t}')" style="border:1px solid ${on ? c : '#dee2e6'}; padding:5px 12px; border-radius:8px; cursor:pointer; font-size:12px; font-weight:bold; background:${on ? c : '#fff'}; color:${on ? '#fff' : '#95a5a6'}; ${n ? '' : 'opacity:0.45;'}">${on ? '✅' : '⬜'} ${t} <span style="font-weight:normal; opacity:0.8;">${n}</span></button>`;
            }).join('')}
        </div>
        <div style="display:flex; flex-wrap:wrap; gap:8px; margin-bottom:12px; font-size:13px;">
            <span style="background:#fff; border:1px solid #ecf0f1; border-radius:8px; padding:6px 12px;">학생 <b>${list.length}</b>명 · 시험 <b>${exams.length}</b>개${st.minCnt > 1 ? ` · ${st.minCnt}회 이상만` : ''}</span>
            <span style="background:#fff; border:1px solid #ecf0f1; border-radius:8px; padding:6px 12px;">최근 두 시험 비교: <b style="color:#e74c3c;">▲${up}</b>명 · <b style="color:#2980b9;">▼${down}</b>명</span>
        </div>
        ${!list.length || !exams.length ? '<div style="text-align:center; padding:25px; color:#95a5a6;">조건에 맞는 성적이 없어요.</div>' : `
        <div style="overflow:auto; max-height:560px; border:1px solid #ecf0f1; border-radius:8px;">
            <table style="border-collapse:separate; border-spacing:0; font-size:12px; background:#fff; min-width:100%;">
                <thead><tr style="color:#7f8c8d;">
                    <th style="${stickyTh} top:0; z-index:3; padding:8px 10px; text-align:left; min-width:120px; border-bottom:1px solid #dee2e6;">이름</th>
                    ${exams.map(e => `<th style="position:sticky; top:0; z-index:1; background:#f4f6f7; padding:8px 6px; white-space:nowrap; border-bottom:1px solid #dee2e6;">${shortEx(e)}</th>`).join('')}
                    <th style="position:sticky; top:0; z-index:1; background:#eef6fb; padding:8px 8px; white-space:nowrap; border-bottom:1px solid #dee2e6;">평균</th>
                    <th style="position:sticky; top:0; z-index:1; background:#eef6fb; padding:8px 8px; white-space:nowrap; border-bottom:1px solid #dee2e6;">최근 흐름</th>
                </tr></thead>
                <tbody>
                ${list.map(x => {
                    const mine = x.sid === mySid;
                    const bg = mine ? '#fff8e1' : '#fff';
                    return `<tr>
                        <td style="position:sticky; left:0; z-index:1; background:${bg}; padding:6px 10px; white-space:nowrap; border-top:1px solid #f1f2f6; ${mine ? 'box-shadow:inset 3px 0 0 #f1c40f;' : ''}">${nameCell(x)}</td>
                        ${exams.map(ex => { const v = x.vals[ex]; return `<td style="background:${bg}; text-align:center; padding:6px; border-top:1px solid #f1f2f6; color:${tone(ex, v)};">${v ? v : '<span style="color:#dfe6e9;">·</span>'}</td>`; }).join('')}
                        <td style="background:${mine ? '#fff8e1' : '#f7fbfd'}; text-align:center; padding:6px 8px; border-top:1px solid #f1f2f6; font-weight:900;">${x.avg || '-'}<span style="color:#95a5a6; font-weight:normal; font-size:10px;"> (${x.cnt}회)</span></td>
                        <td style="background:${mine ? '#fff8e1' : '#f7fbfd'}; text-align:center; padding:6px 8px; border-top:1px solid #f1f2f6;">${x.trend == null ? '<span style="color:#dfe6e9;">-</span>' : window.__deltaHtml(x.last, x.prev, lowerBetter)}</td>
                    </tr>`;
                }).join('')}
                </tbody>
            </table>
        </div>
        <div style="font-size:11px; color:#95a5a6; margin-top:8px; line-height:1.6;">
            숫자: <b>${metricLabel}</b>${st.metric === 'rank' ? ' (그 시험에서 이 반 학생끼리 백분위 합 순)' : ''}. 초록 = 그 시험 반 평균보다 좋음, 빨강 = 반 평균보다 낮음. · = 안 본 시험.<br>
            평균 = 본 시험만, 4회 이상이면 최고 · 최저 빼고 (괄호 = 본 횟수). 최근 흐름 = 그 학생이 마지막으로 본 두 시험 비교 (중간에 빠진 시험은 건너뜀). 이름을 누르면 그 학생 상세가 열려요.
        </div>`}
    </div>`;
};

// =========================================================
// 💡 [신규 기능] 정오표 상세 분석에 답안 분포(①~⑤ 선택 비율) 붙이기 (2026-11-29)
// - DB 함수 mock_answer_list / mock_answer_key / mock_answer_dist (work_step30.sql)
// - 개인 답안은 받지 않고 "몇 명이 몇 번을 골랐는지"만 받음. 과목 응시 3명 미만이면 서버가 안 돌려줌
// - 답안 자료가 있는 시험에만 칸이 생김. 새 시험이 올라오면 코드 수정 없이 붙음
// =========================================================
window.__ansListCache = null;
window.__ansKeyCache = {};
window.__ansDistCache = {};

// 답 값 정리: '①' → '1', ' 3 ' → '3'
window.__ansNorm = function(v) {
    const s = String(v == null ? '' : v).replace(/\s/g, '').replace(/[①②③④⑤]/g, c => String('①②③④⑤'.indexOf(c) + 1));
    const m = s.match(/[1-5]/);
    return m ? m[0] : s;
};
// 시험 이름 ↔ 정답 세트(mock_id) 짝 찾기: 같으면 바로, 아니면 월 · 시험 종류가 같은 것
window.__ansMatchKey = function(examLabel, keyIds) {
    if (!keyIds.length) return null;
    const flat = x => String(x || '').replace(/[\s_\-·.]/g, '');
    const exact = keyIds.find(k => flat(k) === flat(examLabel));
    if (exact) return exact;
    const month = x => { const m = String(x).match(/(\d{1,2})\s*월/) || String(x).match(/(?:^|\D)20\d\d[_\-.]?(\d{2})(?:\D|$)/); return m ? Number(m[1]) : null; };
    const type = x => getExamType(String(x));
    const scored = keyIds.map(k => ({ k, s: (month(k) !== null && month(k) === month(examLabel) ? 2 : 0) + (type(k) === type(examLabel) && type(k) !== '기타' ? 2 : 0) + (flat(k).includes(flat(examLabel)) || flat(examLabel).includes(flat(k)) ? 1 : 0) }))
        .sort((a, b) => b.s - a.s);
    if (scored[0].s >= 2) return scored[0].k;
    return keyIds.length === 1 ? keyIds[0] : null;
};
// 답안 과목 이름 → 과목 키 ('국어-언매' → 언어와매체, '생명과학1' → 생명과학1)
window.__ansSubjKey = function(subject) {
    const s = String(subject || '').replace(/\s/g, '');
    if (/^(국어|수학)/.test(s)) { const tail = s.slice(2).replace(/^[-_()]+|[()]+$/g, ''); return tail ? window.__subjKey(tail) : s.slice(0, 2); }
    return window.__subjKey(s);
};
// 답안 과목 → 정답 (번호 → {ans, pt})
//   '국어-언매' = 정답표 '국어'(공통) + '언어와매체'(선택), '수학-미적분' = '수학' + '미적분'
//   선택 과목 번호가 1부터 적혀 있으면 공통 문항 수만큼 뒤로 밀기 (35번~ / 23번~)
// 💡 답 값 그대로 정리 (주관식용): 공백 제거, ①~⑤ → 1~5, 숫자면 앞자리 0 제거 ('012' → '12')
window.__ansRaw = function(v) {
    let s = String(v == null ? '' : v).replace(/\s/g, '').replace(/[①②③④⑤]/g, c => String('①②③④⑤'.indexOf(c) + 1));
    if (/^\d+$/.test(s)) s = s.replace(/^0+(?=\d)/, '');
    return s;
};
// 💡 주관식 문항: 정답이 1~5 한 자리가 아닌 숫자이거나, 수학 단답형 번호(공통 16~22 · 선택 29~30)
window.__ansIsSubj = function(sec, q, keyAns) {
    if (keyAns && /^\d+$/.test(keyAns) && !/^[1-5]$/.test(keyAns)) return true;
    const isMath = sec === '수학공통' || ['미적분', '확률과통계', '기하'].includes(sec);
    return isMath && ((q >= 16 && q <= 22) || q >= 29);
};
window.__ansValsCache = {};
window.__ansGetVals = function(exam, subject, qs) {
    const ck = exam + '|' + subject + '|' + qs.join(',');
    if (!window.__ansValsCache[ck]) {
        const call = () => _supabase.rpc('mock_answer_vals', { p_exam: exam, p_subject: subject, p_qs: qs })
            .then(r => { if (r.error) throw r.error; return r.data || []; });
        window.__ansValsCache[ck] = call()
            .catch(() => new Promise(res => setTimeout(res, 800)).then(call))
            .catch(e => { delete window.__ansValsCache[ck]; console.warn('주관식 답 불러오기 실패(무시):', e); return null; });
    }
    return window.__ansValsCache[ck];
};
window.__ansKeyFor = function(subject, keyRows) {
    const out = {};
    const put = (rows, offset) => rows.forEach(r => {
        const raw = window.__ansRaw(r.correct_answer);
        out[Number(r.question_num) + offset] = { ans: /^\d+$/.test(raw) ? raw : window.__ansNorm(r.correct_answer), pt: r.point_value }; // 💡 주관식 '12' 가 '1' 로 잘리지 않게
    });
    const s = String(subject || '').replace(/\s/g, '');
    const head = s.startsWith('국어') ? '국어' : s.startsWith('수학') ? '수학' : null;
    if (head) {
        const common = keyRows.filter(r => window.__subjKey(r.subject) === head);
        const choiceKey = window.__ansSubjKey(s);
        const choice = choiceKey && choiceKey !== head ? keyRows.filter(r => window.__subjKey(r.subject) === choiceKey) : [];
        put(common, 0);
        const minQ = Math.min(...choice.map(r => Number(r.question_num)));
        put(choice, minQ === 1 ? common.length : 0);
        return out;
    }
    put(keyRows.filter(r => window.__sameSubj(r.subject, s)), 0);
    return out;
};
window.__loadAnsList = async function(force) {
    if (window.__ansListCache && !force) return window.__ansListCache;
    const { data, error } = await _supabase.rpc('mock_answer_list');
    if (error) throw error;
    const exams = {}, keys = {};
    (data || []).forEach(r => {
        if (r.kind === 'answer') (exams[r.label] = exams[r.label] || {})[r.subject] = r.n;
        else if (r.kind === 'key') (keys[r.label] = keys[r.label] || {})[r.subject] = r.n;
    });
    window.__ansListCache = { exams, keys };
    return window.__ansListCache;
};
// 이 시험에 답안 자료가 있으면 { exam, subjects, keyId }, 없으면 null (DB 함수가 아직 없어도 null → 예전 화면 그대로)
// 💡 [속도 2026-11-29] 예전: 정오표를 다 그린 뒤 → 과목마다 하나씩 차례로 함수 호출 (10번 넘게 줄 서서 기다림)
//    지금: 정오표를 받을 때 같이 시작, 정답 · 내 답 · 과목별 분포를 한꺼번에(동시에) 요청, 받은 것부터 바로 채움
window.__ansSubsFor = function(subjects, secKey) {
    return subjects.filter(s => {
        const t = String(s).replace(/\s/g, '');
        if (secKey === '국어공통') return t.startsWith('국어');
        if (secKey === '수학공통') return t.startsWith('수학');
        return window.__ansSubjKey(t) === secKey;
    });
};
window.__ansPrepare = async function(exam, studentId, wantNames) {
    try {
        const list = await window.__loadAnsList();
        const subjects = Object.keys(list.exams[exam] || {});
        if (!subjects.length) return null;
        const info = { exam, subjects, keyId: window.__ansMatchKey(exam, Object.keys(list.keys)) };
        // 바로 요청 시작 (결과는 약속(Promise)으로 들고 있다가 표를 채울 때 씀)
        info.keyP = window.__ansGetKey(info.keyId);
        info.mineP = window.__ansGetMine(exam, studentId);
        const want = new Set(['국어공통', '수학공통', ...(wantNames || []).filter(Boolean).map(n => window.__subjKey(n))]);
        [...new Set([...want].flatMap(k => window.__ansSubsFor(subjects, k)))].forEach(sub => window.__ansGetDist(exam, sub).catch(() => null));
        return info;
    } catch (e) { console.warn('답안 분포 목록 실패(무시):', e); return null; }
};
// 같은 요청은 한 번만 (진행 중인 것도 같이 기다림)
window.__ansGetDist = function(exam, subject) {
    const ck = exam + '|' + subject;
    if (!window.__ansDistCache[ck]) {
        // 💡 실패(시간 초과 등)하면 0.8초 뒤 한 번 더. 그래도 안 되면 그 과목만 빈칸
        const call = () => _supabase.rpc('mock_answer_dist', { p_exam: exam, p_subject: subject, p_teacher: null })
            .then(r => { if (r.error) throw r.error; return r.data || []; });
        window.__ansDistCache[ck] = call()
            .catch(() => new Promise(res => setTimeout(res, 800)).then(call))
            .catch(e => { delete window.__ansDistCache[ck]; throw e; });
    }
    return window.__ansDistCache[ck];
};
window.__ansGetKey = function(keyId) {
    if (!keyId) return Promise.resolve([]);
    if (!window.__ansKeyCache[keyId]) {
        window.__ansKeyCache[keyId] = _supabase.rpc('mock_answer_key', { p_mock_id: keyId })
            .then(r => { if (r.error) { delete window.__ansKeyCache[keyId]; return []; } return r.data || []; });
    }
    return window.__ansKeyCache[keyId];
};
window.__ansMineCache = {};
window.__ansGetMine = function(exam, sid) {
    if (!sid) return Promise.resolve([]);
    const ck = exam + '|' + sid;
    if (!window.__ansMineCache[ck]) {
        window.__ansMineCache[ck] = _supabase.rpc('mock_answer_mine', { p_exam: exam, p_student_id: String(sid) })
            .then(r => { if (r.error) { console.warn('내 답 불러오기 실패(무시):', r.error); delete window.__ansMineCache[ck]; return []; } return r.data || []; });
    }
    return window.__ansMineCache[ck];
};
// 정오표 표의 빈 칸(내 답 · 정답 · 배점 · ①~⑤)을 채우기. sec = '국어공통' · '수학공통' · 과목 키
window.__fillAnsCells = async function(container, info, studentId) {
    const cells = [...container.querySelectorAll('.ans-c, .ans-my, .ans-key, .ans-pt')];
    if (!cells.length) return;
    const secs = [...new Set(cells.map(c => c.dataset.sec))];
    const mark = ['', '①', '②', '③', '④', '⑤'];
    // 1) 필요한 과목 분포를 모두 동시에 요청 (이미 요청 중이면 그대로 기다림)
    const subsBySec = {};
    secs.forEach(sec => { subsBySec[sec] = window.__ansSubsFor(info.subjects, sec); });
    const distP = {};
    [...new Set(Object.values(subsBySec).flat())].forEach(s => { distP[s] = window.__ansGetDist(info.exam, s).catch(e => { console.warn('답안 분포 실패(무시):', e); return null; }); });
    const [keyRows, mineRows] = await Promise.all([info.keyP || window.__ansGetKey(info.keyId), info.mineP || window.__ansGetMine(info.exam, studentId)]);
    if (!container.isConnected) return;

    // 2) 과목 묶음마다: 분포가 오는 대로 채움 (내 답 · 정답 · 배점도 같이)
    const fillSec = async (sec) => {
        const subs = subsBySec[sec];
        const sum = {}, right = {}, ptOf = {}, keyRaw = {};
        let hidden = 0, people = 0;
        subs.forEach(s => {
            const key = window.__ansKeyFor(s, keyRows);
            Object.keys(key).forEach(q => { if (keyRaw[q] == null && key[q].ans) keyRaw[q] = key[q].ans; if (ptOf[q] == null && key[q].pt != null && key[q].pt !== '') ptOf[q] = key[q].pt; });
        });
        // 💡 주관식 문항 찾기 (이 묶음 표에 있는 번호 중)
        const rowQs = [...new Set([...container.querySelectorAll(`.ans-c[data-sec="${sec}"]`)].map(c => Number(c.dataset.q)))];
        const subjQ = new Set(rowQs.filter(q => window.__ansIsSubj(sec, q, keyRaw[q])));
        Object.keys(keyRaw).forEach(q => { if (!subjQ.has(Number(q)) && /^[1-5]$/.test(keyRaw[q])) right[q] = Number(keyRaw[q]); });
        // 주관식: 문항별 많이 쓴 답 (여러 선택과목이면 합침)
        const vals = {}; let valsFailed = false;
        if (subjQ.size) {
            const qs = [...subjQ].sort((a, b) => a - b);
            const got = await Promise.all(subs.map(s => window.__ansGetVals(info.exam, s, qs)));
            got.forEach(rows => {
                if (!rows) { valsFailed = true; return; }
                const seenN = {};
                rows.forEach(x => {
                    const q = Number(x.q), v = window.__ansRaw(x.v);
                    const o = vals[q] = vals[q] || { n: 0, c: {} };
                    if (!seenN[q]) { o.n += Number(x.n) || 0; seenN[q] = 1; }
                    o.c[v] = (o.c[v] || 0) + (Number(x.cnt) || 0);
                });
            });
        }
        const distRows = await Promise.all(subs.map(s => distP[s]));
        let failed = 0;
        distRows.forEach(rows => {
            if (!rows) { failed++; return; }
            const head = rows.find(x => Number(x.q) === 0);
            const n0 = head ? Number(head.n) : 0;
            if (rows.length <= 1) { hidden += n0; return; }
            people += n0;
            rows.filter(x => Number(x.q) > 0).forEach(x => {
                const q = Number(x.q);
                const a = sum[q] = sum[q] || { n: 0, c: [0, 0, 0, 0, 0] };
                a.n += Number(x.n) || 0;
                for (let i = 1; i <= 5; i++) a.c[i - 1] += Number(x['c' + i]) || 0;
            });
        });
        // 내 답: 이 과목 묶음에 해당하는 내 답안 줄
        const mine = {};
        mineRows.filter(r => subs.includes(r.subject)).forEach(r => { mine[Number(r.q)] = window.__ansRaw(r.ans); });
        if (!container.isConnected) return;

        container.querySelectorAll(`[data-sec="${sec}"]`).forEach(cell => {
            const q = Number(cell.dataset.q);
            const r = right[q] || null;
            const my = mine[q] && /^[1-5]$/.test(mine[q]) ? Number(mine[q]) : null;
            if (subjQ.has(q) && !cell.classList.contains('ans-pt') && !cell.classList.contains('goal-chk')) {
                // 💡 주관식: 숫자 그대로 · ①~⑤ 자리는 한 칸 요약
                const k = keyRaw[q] || '', m = mine[q] || '';
                if (cell.classList.contains('ans-key')) { cell.innerHTML = k ? `<span style="color:#1e8449;">${window.__esc(k)}</span>` : '<span style="color:#d5d8dc; font-size:12px;">-</span>'; return; }
                if (cell.classList.contains('ans-my')) { cell.innerHTML = m ? `<span style="color:${k ? (m === k ? '#2980b9' : '#e74c3c') : '#2c3e50'};">${window.__esc(m)}</span>` : '<span style="color:#d5d8dc; font-size:12px;" title="답 없음">-</span>'; return; }
                if (Number(cell.dataset.i) !== 1) { cell.remove(); return; }
                cell.colSpan = 5;
                cell.style.textAlign = 'left';
                const o = vals[q];
                if (!o || !o.n) {
                    cell.innerHTML = `<span style="font-size:11px; color:#8e44ad; font-weight:bold; background:#f5eef8; padding:2px 6px; border-radius:4px;">주관식</span> <span style="color:${valsFailed ? '#e67e22' : '#bdc3c7'}; font-size:11px;">${valsFailed ? '불러오기 실패 · 새로고침' : hidden && !people ? '3명 미만이라 숨김' : '자료 없음'}</span>`;
                    return;
                }
                const pc = c => Math.round(c / o.n * 1000) / 10;
                const okP = k ? pc(o.c[k] || 0) : null;
                const wrongs = Object.entries(o.c).filter(([v]) => v !== '' && v !== k).sort((a, b) => b[1] - a[1]).slice(0, 3);
                const blank = o.c[''] || 0;
                const myWrong = m && m !== k;
                cell.title = `주관식 · 응시 ${o.n}명 (같은 답을 쓴 학생이 2명 이상인 답만 보여요)`;
                cell.innerHTML = `<div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap; font-size:12px; color:#2c3e50; white-space:nowrap;">
                    <span style="font-size:11px; color:#8e44ad; font-weight:bold; background:#f5eef8; padding:2px 6px; border-radius:4px;">주관식</span>
                    ${k ? `<span>정답 <b style="color:#1e8449; font-size:14px;">${window.__esc(k)}</b> <b style="color:#1e8449;">${okP}%</b></span>
                    <span style="display:inline-block; width:50px; height:6px; background:#f1f2f6; border-radius:3px; overflow:hidden; vertical-align:middle;"><span style="display:block; width:${okP}%; height:6px; background:#27ae60;"></span></span>` : ''}
                    <span style="color:#7f8c8d;" title="많이 쓴 오답">오답</span>
                    ${wrongs.length ? wrongs.map(([v, c]) => `<span style="${myWrong && v === m ? 'box-shadow:inset 0 0 0 2px #e74c3c; border-radius:5px; padding:1px 5px;' : ''}"><b style="color:#c0392b; font-size:13px;">${window.__esc(v)}</b> <span style="color:#c0392b;">${pc(c)}%</span></span>`).join('<span style="color:#d5d8dc;">·</span>') : '<span style="color:#bdc3c7;">없음</span>'}
                    ${blank ? `<span style="color:#95a5a6;">· 빈칸 ${pc(blank)}%</span>` : ''}
                </div>`;
                return;
            }
            if (cell.classList.contains('ans-key')) {
                cell.innerHTML = r ? `<span style="color:#1e8449;">${r}</span>` : '<span style="color:#d5d8dc; font-size:12px;">-</span>';
                return;
            }
            if (cell.classList.contains('ans-pt')) {
                // 💡 배점: 3점 이상 굵게, 틀린 문항의 3점은 빨강
                const pt = ptOf[q];
                if (pt == null || pt === '') { cell.innerHTML = '<span style="color:#d5d8dc; font-size:12px;">-</span>'; return; }
                const big = Number(pt) >= 3, wrong = cell.dataset.o === '0';
                cell.innerHTML = `<span style="font-size:11.5px; color:${big && wrong ? '#e57368' : big ? '#5d6d7e' : '#aab4be'}; font-weight:${big ? 700 : 'normal'};">${window.__esc(pt)}점</span>`;
                return;
            }
            if (cell.classList.contains('goal-chk')) { cell.dataset.pt = ptOf[q] == null ? '' : String(ptOf[q]); return; }
            if (cell.classList.contains('ans-my')) {
                cell.innerHTML = my ? `<span style="color:${r ? (my === r ? '#2980b9' : '#e74c3c') : '#2c3e50'};">${my}</span>` : `<span style="color:#d5d8dc; font-size:12px;" title="${mine[q] ? '표시 이상: ' + window.__esc(mine[q]) : '답 없음'}">-</span>`;
                return;
            }
            const i = Number(cell.dataset.i);
            const a = sum[q];
            if (!a || !a.n) {
                cell.innerHTML = i === 3 ? `<span style="color:${failed ? '#e67e22' : '#d5d8dc'}; font-size:11px;">${failed && !people ? '불러오기 실패 · 새로고침' : hidden && !people ? '3명 미만' : '-'}</span>` : '';
                return;
            }
            let w = null;
            a.c.forEach((v, k) => { if (k + 1 !== r && v > 0 && (w === null || v > a.c[w - 1])) w = k + 1; });
            if (w && a.c[w - 1] / a.n < 0.1) w = null; // 💡 오답이 10% 미만이면 빨강 안 칠함
            const p = Math.round(a.c[i - 1] / a.n * 1000) / 10;
            const isR = i === r, isW = i === w, isMy = i === my;
            cell.style.background = isR ? '#e8f8ef' : isW ? '#fdecea' : '';
            cell.style.boxShadow = isMy ? `inset 0 0 0 2px ${r && my !== r ? '#e74c3c' : '#2c3e50'}` : ''; // 💡 틀린 내 답은 빨간 테두리
            cell.style.borderRadius = isMy ? '6px' : '';
            cell.title = `${mark[i]} ${p}% (${a.c[i - 1]}/${a.n}명)${isR ? ' · 정답' : ''}${isW ? ' · 가장 많이 고른 오답' : ''}${isMy ? ' · 내 답' : ''}`;
            cell.innerHTML = `<div style="font-weight:${isR || isW || isMy ? 900 : 'normal'}; color:${isR ? '#1e8449' : isW ? '#c0392b' : p === 0 ? '#d5d8dc' : '#2c3e50'};">${p}%</div>
                <div style="height:6px; background:#f1f2f6; border-radius:3px; margin-top:4px; overflow:hidden;"><div style="width:${p}%; height:6px; background:${isR ? '#27ae60' : isW ? '#e74c3c' : '#bdc3c7'};"></div></div>`;
        });
    };
    await Promise.all(secs.map(fillSec));
    [...new Set([...container.querySelectorAll('.goal-chk')].map(c => c.dataset.sid))].forEach(sid => window.__goalCalc(sid));
};
// 💡 배점: 과목 제목 줄에 "틀린 배점 합" + 꼭 맞힐 문항 계산 (저장 없음, 화면에서만)
window.__goalCalc = function(sid) {
    const chks = [...document.querySelectorAll(`.goal-chk[data-sid="${sid}"]`)];
    const pt = c => Number(c.dataset.pt) || 0;
    const noPt = chks.every(c => !c.dataset.pt);
    const wrong = chks.filter(c => c.dataset.o === '0');
    const byPt = {};
    wrong.forEach(c => { const k = pt(c); byPt[k] = (byPt[k] || 0) + 1; });
    const wEl = document.querySelector(`.sec-wrong[data-sid="${sid}"]`);
    if (wEl) {
        // 💡 "내 점수 / 이 묶음 만점 · 틀린 N문항 · ⭐ 놓친 쉬운 점수" (만점 = 이 묶음 문항 배점 합 → 국어 공통 76 · 탐구 50 등 자동)
        //    3점×6 같은 내역은 마우스를 올리면 보임
        if (noPt) { wEl.textContent = wrong.length ? `틀린 문항 ${wrong.length}개` : ''; wEl.title = ''; }
        else {
            const full = chks.reduce((a, c) => a + pt(c), 0), lost = wrong.reduce((a, c) => a + pt(c), 0);
            const easy = wrong.filter(c => Number(c.dataset.rate) >= 70), easyPt = easy.reduce((a, c) => a + pt(c), 0);
            wEl.innerHTML = `<span style="color:#2c3e50; font-size:14px; font-weight:800;">${full - lost}</span><span style="color:#7f8c8d; font-weight:normal;"> / ${full}점</span>`
                + (wrong.length ? ` <span style="color:#c0392b;">· 틀린 ${wrong.length}문항</span>` : ' <span style="color:#1e8449;">· 틀린 문항 없음</span>')
                + (easyPt && !chks.some(c => c.checked) ? ` <span style="color:#b9770e;">· ⭐ 놓친 쉬운 점수 −${easyPt}점</span>` : '');
            wEl.title = wrong.length ? `틀린 배점 −${lost}점 (${Object.keys(byPt).sort((a, b) => b - a).map(k => `${k}점×${byPt[k]}`).join(' · ')})${easy.length ? `\n⭐ 쉬운 문항 = 정답률 70% 이상인데 틀린 ${easy.length}문항` : ''}` : '';
            wEl.style.cursor = wrong.length ? 'help' : '';
        }
    }
    const on = chks.filter(c => c.checked);
    const gEl = document.querySelector(`.sec-goal[data-sid="${sid}"]`);
    if (!gEl) return;
    if (!on.length) { gEl.innerHTML = ''; return; }
    const goal = on.reduce((a, c) => a + pt(c), 0);
    const got = on.filter(c => c.dataset.o === '1').reduce((a, c) => a + pt(c), 0);
    const miss = on.filter(c => c.dataset.o === '0');
    const unit = noPt ? '문항' : '점';
    const val = arr => noPt ? arr.length : arr.reduce((a, c) => a + pt(c), 0);
    gEl.innerHTML = `| 꼭 맞힐 문항 <b>${on.length}개</b> = 확보 목표 <b>${val(on)}${unit}</b> · 그중 맞힘 <b style="color:#2980b9;">${val(on.filter(c => c.dataset.o === '1'))}${unit}</b> · 놓침 <b style="color:#c0392b;">${val(miss)}${unit}</b> (${miss.length}문항)`;
};
// 💡 틀린 문항만 보기 (켜고 끄기, 화면에서만)
window.__wrongOnly = function(sid, btn) {
    const box = document.getElementById(sid); if (!box) return;
    const on = btn.dataset.on !== '1';
    btn.dataset.on = on ? '1' : '';
    btn.textContent = on ? '전체 문항 보기' : '틀린 문항만 보기';
    btn.style.background = on ? '#c0392b' : '#fff'; btn.style.color = on ? '#fff' : '#c0392b';
    box.querySelectorAll('tr.ans-row').forEach(tr => { tr.style.display = on && tr.dataset.o === '1' ? 'none' : ''; });
};
window.__goalAuto = function(sid, minRate) {
    document.querySelectorAll(`.goal-chk[data-sid="${sid}"]`).forEach(c => { c.checked = minRate != null && Number(c.dataset.rate) >= minRate; });
    window.__goalCalc(sid);
};

init();
