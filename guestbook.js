// guestbook.js - 즉시 로드(SWR 캐시 + 프리페치), 커피런 공지 상단 고정, 10개 페이지네이션

class GuestbookManager {
    constructor() {
        this.COOLDOWN_MS = 30 * 1000;
        this.CACHE_KEY = 'coffeerun_guestbook_cache_v1';
        this.LAST_POST_KEY = 'coffeerun_guestbook_last_post';
        this.PAGE_SIZE = 10;
        this.currentPage = 1;
        this.entries = [];
        this.hasLoadedOnce = false;
        this.isFetching = false;
        this.initialized = false;

        // 소스코드 고정 공지 (날짜 없음, 모든 페이지 최상단 고정)
        this.PINNED_NOTICE = {
            name: '커피런',
            message: '커피런 2.0 방명록 오픈했습니다! 자유롭게 한 줄 응원이나 후기를 남겨주세요.',
            date: '',
            pinned: true
        };

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.init());
        } else {
            this.init();
        }
    }

    get apiUrl() {
        return (typeof CONFIG !== 'undefined' && CONFIG.GUESTBOOK_API_URL) ? CONFIG.GUESTBOOK_API_URL.trim() : '';
    }

    init() {
        if (this.initialized) return;
        this.initialized = true;

        const form = document.getElementById('guestbookForm');
        const msgInput = document.getElementById('gbMessageInput');
        const counter = document.getElementById('gbCounter');

        if (msgInput && counter) {
            msgInput.addEventListener('input', () => {
                counter.textContent = `${msgInput.value.length}/100`;
            });
        }

        if (form) {
            form.addEventListener('submit', (e) => {
                e.preventDefault();
                this.submitEntry();
            });
        }

        // 1) 캐시가 있으면 0ms 즉시 렌더링 (로딩 대기 없음)
        const cached = this.readCache();
        if (cached && cached.length > 0) {
            this.entries = cached;
            this.hasLoadedOnce = true;
            this.renderCurrentPage();
        } else {
            this.renderCurrentPage();
        }

        // 2) 로비 진입 즉시 백그라운드 프리페치 (방명록 탭 클릭 시 바로 표시)
        this.loadEntries(true);
    }

    async open(focusInput = false, customPlaceholder = null) {
        if (typeof switchLobbyTab === 'function') {
            switchLobbyTab('guestbook');
        }
        const msgEl = document.getElementById('gbMessageInput');
        if (msgEl) {
            msgEl.placeholder = customPlaceholder || '한 줄 응원이나 후기를 남겨주세요!';
        }
        this.setStatus(this.apiUrl ? '' : '로컬 미리보기 모드');

        // 이미 캐시/프리페치된 데이터가 있으면 즉시 표시하고 백그라운드에서만 갱신
        if (this.hasLoadedOnce) {
            this.renderCurrentPage();
            this.loadEntries(true);
        } else {
            await this.loadEntries(false);
        }

        if (focusInput) {
            const nameEl = document.getElementById('gbNameInput');
            if (nameEl) nameEl.focus();
        }
    }

    // (사용자 입력 기반 고정 로직 제거 — 사칭 원천 차단)

    setStatus(text, isError = false) {
        const el = document.getElementById('gbStatus');
        if (!el) return;
        el.textContent = text;
        el.classList.toggle('error', isError);
    }

    async loadEntries(silent = false) {
        if (this.isFetching) return;
        const listEl = document.getElementById('guestbookList');

        if (!this.apiUrl) {
            this.entries = this.readCache() || [];
            this.hasLoadedOnce = true;
            this.renderCurrentPage();
            return;
        }

        if (!silent && !this.hasLoadedOnce && listEl) {
            listEl.innerHTML = '<div class="gb-empty">불러오는 중...</div>';
        }

        this.isFetching = true;
        try {
            const res = await fetch(this.apiUrl, { method: 'GET' });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            const items = Array.isArray(data.entries) ? data.entries : [];
            this.entries = items;
            this.hasLoadedOnce = true;
            this.writeCache(items);
            this.renderCurrentPage();
        } catch (err) {
            console.error('방명록 불러오기 실패:', err);
            if (!this.hasLoadedOnce && listEl) {
                listEl.innerHTML = '<div class="gb-empty">방명록을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.</div>';
            }
        } finally {
            this.isFetching = false;
        }
    }

    async submitEntry() {
        const nameEl = document.getElementById('gbNameInput');
        const msgEl = document.getElementById('gbMessageInput');
        const btn = document.getElementById('gbSubmitBtn');
        const counter = document.getElementById('gbCounter');

        if (!nameEl || !msgEl || !btn) return;

        const name = nameEl.value.trim().slice(0, 16);
        const message = msgEl.value.trim().slice(0, 100);

        if (!name) {
            this.setStatus('회사명 또는 닉네임을 입력해 주세요.', true);
            nameEl.focus();
            return;
        }

        if (!message) {
            this.setStatus('메시지를 입력해 주세요.', true);
            msgEl.focus();
            return;
        }

        const lastPost = parseInt(localStorage.getItem(this.LAST_POST_KEY) || '0', 10);
        const remainSec = Math.ceil((lastPost + this.COOLDOWN_MS - Date.now()) / 1000);
        if (remainSec > 0) {
            this.setStatus(`${remainSec}초 뒤에 다시 작성할 수 있어요.`, true);
            return;
        }

        btn.disabled = true;
        btn.textContent = '등록 중';
        this.setStatus('');

        const optimisticEntry = { name, message, date: this.formatNow() };

        try {
            if (!this.apiUrl) {
                const updated = [optimisticEntry, ...this.entries].slice(0, 50);
                this.entries = updated;
                this.writeCache(updated);
                localStorage.setItem(this.LAST_POST_KEY, String(Date.now()));
                this.currentPage = 1;
                this.renderCurrentPage();
            } else {
                const res = await fetch(this.apiUrl, {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    body: JSON.stringify({ name, message })
                });
                if (!res.ok) throw new Error(`HTTP ${res.status}`);
                const result = await res.json().catch(() => ({ ok: true }));
                if (result && result.ok === false) {
                    this.setStatus(result.error || '잠시 후 다시 시도해 주세요.', true);
                    return;
                }

                // 즉시 화면 반영 + 캐시 갱신 (재로딩 기다릴 필요 없음)
                const updated = [optimisticEntry, ...this.entries].slice(0, 50);
                this.entries = updated;
                this.writeCache(updated);
                localStorage.setItem(this.LAST_POST_KEY, String(Date.now()));
                this.currentPage = 1;
                this.renderCurrentPage();
            }

            msgEl.value = '';
            if (counter) counter.textContent = '0/100';
            this.setStatus('방명록이 등록되었습니다!');
        } catch (err) {
            console.error('방명록 등록 실패:', err);
            this.setStatus('등록 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.', true);
        } finally {
            btn.disabled = false;
            btn.textContent = '등록';
        }
    }

    renderCurrentPage() {
        const listEl = document.getElementById('guestbookList');
        const countEl = document.getElementById('gbCountBadge');
        const total = this.entries.length;
        if (countEl) countEl.textContent = String(total);
        if (!listEl) return;

        listEl.innerHTML = '';

        const totalPages = Math.max(1, Math.ceil(total / this.PAGE_SIZE));
        if (this.currentPage > totalPages) this.currentPage = totalPages;

        const startIdx = (this.currentPage - 1) * this.PAGE_SIZE;
        const userPageItems = this.entries.slice(startIdx, startIdx + this.PAGE_SIZE);

        // 모든 페이지 최상단에 소스코드 고정 공지를 항상 표시
        const displayItems = [this.PINNED_NOTICE, ...userPageItems];

        displayItems.forEach((item) => {
            const isPinned = item.pinned === true;
            const card = document.createElement('div');
            card.className = 'gb-item' + (isPinned ? ' gb-pinned' : '');

            const head = document.createElement('div');
            head.className = 'gb-item-head';

            const leftGroup = document.createElement('div');
            leftGroup.className = 'gb-item-author-wrap';

            if (isPinned) {
                const pinBadge = document.createElement('span');
                pinBadge.className = 'gb-pin-badge';
                pinBadge.textContent = '공지';
                leftGroup.appendChild(pinBadge);
            }

            const nameSpan = document.createElement('span');
            nameSpan.className = 'gb-item-name';
            nameSpan.textContent = item.name || '익명 러너';
            leftGroup.appendChild(nameSpan);

            head.appendChild(leftGroup);

            if (!isPinned && item.date) {
                const dateSpan = document.createElement('span');
                dateSpan.className = 'gb-item-date';
                dateSpan.textContent = item.date;
                head.appendChild(dateSpan);
            }

            const msgDiv = document.createElement('div');
            msgDiv.className = 'gb-item-msg';
            msgDiv.textContent = item.message || '';

            card.appendChild(head);
            card.appendChild(msgDiv);
            listEl.appendChild(card);
        });

        this.renderPagination(totalPages);
    }

    renderPagination(totalPages) {
        let pager = document.getElementById('gbPagination');
        const listEl = document.getElementById('guestbookList');
        if (!listEl) return;

        if (!pager) {
            pager = document.createElement('div');
            pager.id = 'gbPagination';
            pager.className = 'gb-pagination';
            listEl.parentNode.appendChild(pager);
        }

        pager.innerHTML = '';
        if (totalPages <= 1) {
            pager.style.display = 'none';
            return;
        }

        pager.style.display = 'flex';

        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'gb-page-btn';
        prevBtn.textContent = '‹';
        prevBtn.disabled = this.currentPage <= 1;
        prevBtn.addEventListener('click', () => {
            if (this.currentPage > 1) {
                this.currentPage--;
                this.renderCurrentPage();
            }
        });
        pager.appendChild(prevBtn);

        for (let p = 1; p <= totalPages; p++) {
            const btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'gb-page-btn' + (p === this.currentPage ? ' active' : '');
            btn.textContent = String(p);
            btn.addEventListener('click', () => {
                this.currentPage = p;
                this.renderCurrentPage();
            });
            pager.appendChild(btn);
        }

        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'gb-page-btn';
        nextBtn.textContent = '›';
        nextBtn.disabled = this.currentPage >= totalPages;
        nextBtn.addEventListener('click', () => {
            if (this.currentPage < totalPages) {
                this.currentPage++;
                this.renderCurrentPage();
            }
        });
        pager.appendChild(nextBtn);
    }

    readCache() {
        try {
            const raw = localStorage.getItem(this.CACHE_KEY);
            if (!raw) return null;
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : null;
        } catch (e) {
            return null;
        }
    }

    writeCache(items) {
        try {
            localStorage.setItem(this.CACHE_KEY, JSON.stringify((items || []).slice(0, 50)));
        } catch (e) {}
    }

    formatNow() {
        const d = new Date();
        const pad = (n) => String(n).padStart(2, '0');
        return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }
}

window.guestbookManager = new GuestbookManager();
