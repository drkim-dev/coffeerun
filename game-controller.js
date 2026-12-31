// game-controller.js - 간소화된 게임 컨트롤러 (복잡한 간격 시스템 제거)

class GameController {
    constructor() {
        this.players = [];
        this.gameRunning = false;
        this.eventSystem = new EventSystem();
        this.renderer = new RaceRenderer();
        this.raceStartTime = 0;
        this.lastFrameTime = 0;
        this.selectedPlayerCount = CONFIG.DEFAULT_PLAYERS;
        this.selectedLoserRank = CONFIG.DEFAULT_LOSER_RANK;
        this.selectedGameDuration = CONFIG.DEFAULT_GAME_DURATION; // 20초 디폴트
        this.shuffledVehicles = [];
        
        // 기타 선택 관련 변수
        this.customRanksSelected = [];
        this.selectionMode = 'single';
        this.playerNames = Array(CONFIG.MAX_PLAYERS).fill('');
        this.previewAnimations = new Map();
        this.pickerAnimations = [];
        this.activePickerSlot = null;
        this.lastResultSummary = '';
        
        // 🆕 개인별 추월 쿨다운 및 타이머 관리
        this.playerOvertakeCooldowns = new Map();
        this.rafId = null;
        this.eventTimers = [];
        this.lastRankingUpdate = 0;
        this.isOvertime = false;
        this.MAX_OVERTIME_MS = 15000; // 무한 루프 방지용 최대 연장 15초
        
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.initialize());
        } else {
            this.initialize();
        }

        // 🆕 게임 팁 목록
        this.gameTips = [
            "스킬 발동시 순위표 색깔이 바뀝니다",
            "20초 게임은 빠른 속도로 진행됩니다", 
            "꼴찌 부스트로 역전 기회를 노려보세요",
            "대혼란 스킬로 모든 순위가 뒤바뀔 수 있어요",
            "번개 공격은 상위권을 마비시킵니다",
            "저격 스킬로 1등과 꼴찌가 자리를 바꿔요",
            "각성 스킬로 하위권이 동시에 빨라집니다",
            "실시간 순위를 확인하며 게임을 즐겨보세요",
            "추월 시 캐릭터가 2배 빨라집니다",
            "모바일에서도 최적화되어 즐길 수 있어요"
        ];
        
        this.loadingAnimation = null;
    }


    cleanupResources() {
        // 1.  플레이어별 Lottie 인스턴스 모두 destroy
        if (this.players && Array.isArray(this.players)) {
            this.players.forEach(player => {
            // Lottie 인스턴스 파괴
            if (player.lottieAnimation && typeof player.lottieAnimation.destroy === 'function') {
                player.lottieAnimation.destroy();
                player.lottieAnimation = null;
            }
            // 플레이어 관련 DOM 참조 끊기
            player.element = null;
            player.nameElement = null;
            });
        }

        // 2.  프리뷰(PLAYER INPUT)들의 Lottie 인스턴스 destroy
        // 프리뷰를 위해 따로 관리하는 배열/Map이 있으면 반복 처리, 없으면 아래처럼 시도
        document.querySelectorAll('.lottie-preview').forEach(previewEl => {
            // 만약 previewEl에 직접적으로 lottie 인스턴스가 없다면 이 부분은 생략 가능(확인 필요)
            // 혹시 lottie가 자동 관리하는 인스턴스가 있다면, 아래처럼 수행하세요
            try {
            if (previewEl && previewEl.firstChild && typeof previewEl.firstChild.destroy === 'function') {
                previewEl.firstChild.destroy();
            }
            } catch (e) { /* 무시 */ }
            previewEl.innerHTML = '';
        });

        // 3.  로딩/기타 Lottie 애니메이션 destroy
        if (this.loadingAnimation) {
            this.loadingAnimation.destroy();
            this.loadingAnimation = null;
        }

        // 4.  트랙 등 주요 DOM 요소 완전 초기화
        const raceTrack = document.getElementById('raceTrack');
        if (raceTrack) raceTrack.innerHTML = '';

        // 5. 기타 상태/참조 해제
        this.players = [];
        this.playerOvertakeCooldowns.clear();
        this.customRanksSelected = [];
        this.selectionMode = 'single';
        // 기타 변수도 필요시 null/초기화

        // 6. 기타 UI 리셋(설정, 인풋 등)도 필요할 수 있음
        // 예시: this.updatePlayerInputs();

        // 7.  이벤트 리스너나 setTimeout/interval 클리어
        // (이 구조는 event/timer가 많지 않으나, 있다면 전부 클리어해줘야 함)
        // 예: clearTimeout(this.어떤타이머ID);

        if (window.performance && window.performance.memory) {
            const m = window.performance.memory;
            console.log(`[cleanup] JS Heap: ${Math.round(m.usedJSHeapSize/1024/1024)}MB / ${Math.round(m.totalJSHeapSize/1024/1024)}MB (limit: ${Math.round(m.jsHeapSizeLimit/1024/1024)}MB)`);
            } else {
            console.log('[cleanup] 현재 사용 메모리 정보 (window.performance.memory)는 이 브라우저에서 지원하지 않음.');
        }
        console.log('[clean] Lottie, DOM, JS 상태/이벤트 모두 클린업 완료');
    }

    initialize() {
        this.initializeUI();
        this.setupPlayerCountSelector();
        this.setupLoserRankSelector();
        this.setupGameDurationSelector(); // 게임시간 선택 설정
        this.setupResizeHandler();
    }

        // 게임시간 선택 설정 (CONFIG 업데이트 추가)
        setupGameDurationSelector() {
            const setupContainer = document.querySelector('.setup-container');
            if (!setupContainer) return;

            setupContainer.addEventListener('click', (e) => {
                const timeBtn = e.target.closest('.time-btn');
                if (timeBtn) {
                    const duration = parseInt(timeBtn.dataset.time);
                    this.selectedGameDuration = duration;
                    
                    //  CONFIG 동적 업데이트
                    updateGameConfig(duration);
                    
                    // 모든 버튼에서 active 클래스 제거
                    document.querySelectorAll('.time-btn').forEach(btn => btn.classList.remove('active'));
                    // 선택된 버튼에 active 클래스 추가
                    timeBtn.classList.add('active');
                    
                    //  시간 표시 업데이트
                    this.updateTimeDisplay();
                    
                    console.log(`🕐 게임 시간 선택: ${duration}초`);
                    
                    // 디버깅용 CONFIG 정보 출력
                    if (CONFIG.DEBUG.SHOW_SPACING_LOGS) {
                        logCurrentConfig();
                    }
                }
            });
        }
        //  시간 표시 업데이트 함수
        updateTimeDisplay() {
            const timeLeft = document.getElementById('timeLeft');
            if (timeLeft) {
                timeLeft.textContent = `${this.selectedGameDuration}.0s`;
            }
        }

    //  간단한 밀어내기 시스템 + 추월 시스템 (개인 쿨다운)
        preventOverlap(players) {
            if (!CONFIG.OVERLAP_PREVENTION.ENABLED) return;
            
            // 🆕 모바일 환경 감지하여 간격 조정
            const isMobile = window.innerWidth <= 768;
            const PUSH_DISTANCE = isMobile ? 
                CONFIG.OVERLAP_PREVENTION.PUSH_DISTANCE * 1.67 : // 모바일: 1.5% × 1.67 = 2.5%
                CONFIG.OVERLAP_PREVENTION.PUSH_DISTANCE;         // PC: 1.5% 유지
            
            const PUSH_FORCE = isMobile ?
                CONFIG.OVERLAP_PREVENTION.PUSH_FORCE * 1.5 :    // 모바일: 밀어내는 힘도 증가
                CONFIG.OVERLAP_PREVENTION.PUSH_FORCE;            // PC: 기본값 유지
            
            const currentTime = Date.now();
            
            for (let i = 0; i < players.length; i++) {
                for (let j = i + 1; j < players.length; j++) {
                    const p1 = players[i];
                    const p2 = players[j];
                    
                    // 스킬 중이거나 스턴/완주 상태면 밀어내기 제외
                    if (p1.stunned || p2.stunned || p1.allowOverlap || p2.allowOverlap) continue;
                    if (p1.finished || p2.finished) continue;
                    
                    // 추월 중인 플레이어는 밀어내기 제외
                    if (p1.isOvertaking || p2.isOvertaking) continue;
                    
                    const distance = Math.abs(p1.progress - p2.progress);
                    
                    if (distance < PUSH_DISTANCE) { //  동적으로 조정된 간격 사용
                        // 앞사람/뒷사람 정의
                        const frontPlayer = p1.progress > p2.progress ? p1 : p2;
                        const backPlayer = p1.progress > p2.progress ? p2 : p1;
                        
                        // 뒷사람의 추월 쿨다운 체크
                        const backPlayerCooldown = this.playerOvertakeCooldowns.get(backPlayer.name) || 0;
                        
                        // 뒷사람이 더 빠르고 개인 쿨다운이 끝났으면 추월 허용
                        if (backPlayer.baseSpeed > frontPlayer.baseSpeed && currentTime > backPlayerCooldown) {
                            // 추월 완료까지 속도 2배 증가!
                            backPlayer.isOvertaking = true;
                            backPlayer.overtakeStartTime = currentTime;
                            // 🆕 모바일에서는 추월 목표도 더 크게
                            const overtakeDistance = isMobile ? 0.04 : 0.03; // 모바일: 4%, PC: 3%
                            backPlayer.overtakeTarget = frontPlayer.progress + overtakeDistance;
                            
                            //console.log(`🏃‍♂️ ${backPlayer.name}이 ${frontPlayer.name}을 추월 시작! (${isMobile ? '모바일' : 'PC'} 모드)`);
                            
                            // 추월한 사람에게 2초 개인 쿨다운 설정
                            this.playerOvertakeCooldowns.set(backPlayer.name, currentTime + 2000);
                            
                        } else {
                            // 간격 유지 - 밀어내기 ( 동적으로 조정된 힘 사용)
                            frontPlayer.progress += PUSH_FORCE;
                            backPlayer.progress -= PUSH_FORCE;
                            
                            // 진행률이 음수가 되지 않도록 제한
                            p1.progress = Math.max(0, p1.progress);
                            p2.progress = Math.max(0, p2.progress);
                        }
                        
                        // 디버그 로그
                        if (CONFIG.DEBUG.SHOW_OVERLAP_PREVENTION) {
                            //console.log(`${isMobile ? '[모바일]' : '[PC]'} 처리: ${p1.name} vs ${p2.name}, 거리: ${distance.toFixed(4)}, 기준: ${PUSH_DISTANCE.toFixed(3)}`);
                        }
                    }
                }
            }
            
            // 만료된 개인 쿨다운 정리
            for (const [playerName, endTime] of this.playerOvertakeCooldowns.entries()) {
                if (currentTime > endTime) {
                    this.playerOvertakeCooldowns.delete(playerName);
                }
            }
        }

    // 추월 알림 삭제 (더 이상 사용 안함)
    // (중복 raceLoop 제거됨 — 하단 raceLoop 단일 사용)


//  로딩 페이지 표시
    async showLoadingPage() {
        const overlay = document.getElementById('loadingOverlay');
        overlay.classList.add('show');
        
        // 게임 설정 요약 업데이트
        this.updateGameSettingsSummary();
        
        // 랜덤 팁 표시
        this.showRandomTip();
        
        // 로딩 애니메이션 시작
        this.startLoadingAnimation();
        
        // 프로그레스 바 애니메이션
        await this.animateLoadingProgress();
        
        // 로딩 완료 후 숨김
        overlay.classList.remove('show');
    }

    //  게임 설정 요약 업데이트
    updateGameSettingsSummary() {
        const playerCountEl = document.getElementById('summaryPlayerCount');
        const gameTimeEl = document.getElementById('summaryGameTime');
        const winConditionEl = document.getElementById('summaryWinCondition');
        
        if (playerCountEl) {
            playerCountEl.textContent = `${this.selectedPlayerCount}명`;
        }
        
        if (gameTimeEl) {
            gameTimeEl.textContent = `${this.selectedGameDuration}초`;
        }
        
        if (winConditionEl) {
            let condition = '';
            if (this.selectionMode === 'single') {
                if (this.selectedLoserRank === 1) condition = '꼴찌';
                else condition = `뒤에서 ${this.selectedLoserRank}등`;
            } else {
                condition = `${this.customRanksSelected.length}개 등수`;
            }
            winConditionEl.textContent = condition;
        }
    }

    //  랜덤 팁 표시
    showRandomTip() {
        const tipEl = document.getElementById('gameTip');
        if (tipEl) {
            const randomTip = this.gameTips[Math.floor(Math.random() * this.gameTips.length)];
            tipEl.textContent = randomTip;
        }
    }

    // 로딩 애니메이션 시작
    startLoadingAnimation() {
        const container = document.getElementById('loadingAnimation');
        if (!container) return;
        
        container.innerHTML = '';
        
        if (typeof lottie === 'undefined') {
            // Lottie가 없으면 기본 스피너
            container.innerHTML = '<div style="width:60px;height:60px;border:4px solid rgba(255,255,255,0.3);border-top:4px solid #feca57;border-radius:50%;animation:spin 1s linear infinite;"></div>';
            
            // 스피너 애니메이션 CSS 추가
            if (!document.getElementById('spinner-styles')) {
                const style = document.createElement('style');
                style.id = 'spinner-styles';
                style.textContent = `
                    @keyframes spin {
                        0% { transform: rotate(0deg); }
                        100% { transform: rotate(360deg); }
                    }
                `;
                document.head.appendChild(style);
            }
            return;
        }
        
        try {
            // 러닝 애니메이션 사용 (가장 적절한 로딩 이미지)
            this.loadingAnimation = lottie.loadAnimation({
                container: container,
                renderer: 'svg',
                loop: true,
                autoplay: true,
                path: 'animations/loading.json' // 달리기 애니메이션이 로딩에 적합
            });
            
            this.loadingAnimation.addEventListener('config_ready', () => {
                this.loadingAnimation.setSpeed(1.5); // 빠르게 돌리기
            });
            
            this.loadingAnimation.addEventListener('data_failed', () => {
                // 실패하면 기본 스피너로 대체
                container.innerHTML = '<div style="width:60px;height:60px;border:4px solid rgba(255,255,255,0.3);border-top:4px solid #feca57;border-radius:50%;animation:spin 1s linear infinite;"></div>';
            });
            
        } catch (error) {
            console.error('로딩 애니메이션 실패:', error);
            container.innerHTML = '<div style="width:60px;height:60px;border:4px solid rgba(255,255,255,0.3);border-top:4px solid #feca57;border-radius:50%;animation:spin 1s linear infinite;"></div>';
        }
    }

    // 프로그레스 바 애니메이션
    async animateLoadingProgress() {
        const progressFill = document.getElementById('loadingProgressFill');
        const progressPercentage = document.getElementById('loadingPercentage');
        
        if (!progressFill || !progressPercentage) return;
        
        // 2.2초 동안 부드럽게 프로그레스 바 채우기 (설정 요약 & 팁 읽을 시간 확보)
        const duration = 2200;
        const steps = 44;
        const stepDuration = duration / steps;
        
        for (let i = 0; i <= steps; i++) {
            const progress = (i / steps) * 100;
            progressFill.style.width = progress + '%';
            progressPercentage.textContent = Math.round(progress) + '%';
            await new Promise(resolve => setTimeout(resolve, stepDuration));
        }
        
        await new Promise(resolve => setTimeout(resolve, 120));
    }
    
    

   // 수정된 startGame 함수
    async startGame() {
        const inputs = document.querySelectorAll('.player-input:not(.hidden) input');
        this.players = [];
        
        inputs.forEach((input, index) => {
            if (input.value.trim()) {
                this.players.push(new Player(
                    input.value.trim(),
                    this.shuffledLottieFiles[index],
                    index
                ));
            }
        });
        
        if (this.players.length < 2) {
            alert('최소 2명 이상 참가해야 합니다!');
            return;
        }
        
        if (this.selectionMode === 'custom' && this.customRanksSelected.length === 0) {
            alert('당첨 등수를 최소 1개 이상 선택해주세요!');
            return;
        }
        
        // 로딩 페이지 표시
        await this.showLoadingPage();
        
        document.body.classList.add('in-race');
        document.querySelector('.setup-container').style.display = 'none';
        document.getElementById('raceContainer').style.display = 'block';
        
        this.renderer.setupRaceTrack(this.players);
        
        await this.showCountdown();
        this.startRace();
    }


    async showCountdown() {
        // 결승선 타일 생성 (플레이어 시작 위치 기준)
        this.renderer.createFinishLineTiles(this.players);
        
        for (let i = 3; i > 0; i--) {
            this.renderer.showCountdown(i);
            await new Promise(resolve => setTimeout(resolve, 1000));
        }
        this.renderer.showCountdown('START!');
        await new Promise(resolve => setTimeout(resolve, 1000));
    }

    startRace() {
        this.gameRunning = true;
        this.isOvertime = false;
        this.raceStartTime = Date.now();
        this.lastFrameTime = this.raceStartTime;
        this.lastRankingUpdate = 0;
        this.eventSystem.reset();
        this.clearEventTimers();
        this.renderer.setOvertimeUI(false);
        
        this.raceLoop();
        this.scheduleEvents();
    }

    // 승부가 이미 확정되었는지 판정 (단일 당첨자 조기 종료 / 복수 당첨자는 끝까지 관전)
    isRaceDecided() {
        const total = this.players.length;
        let finishedCount = 0;
        for (let i = 0; i < total; i++) {
            if (this.players[i].finished) finishedCount++;
        }

        // 전원 완주 시 무조건 종료
        if (finishedCount >= total) return true;

        // 복수 당첨자 모드(2개 이상 등수 선택)는 전원 완주할 때까지 끝까지 관전
        if (this.selectionMode === 'custom' && this.customRanksSelected.length > 1) {
            return false;
        }

        // 단일 당첨 등수 계산 (1-indexed: 1등 = 1, 꼴찌 = total)
        let targetRank;
        if (this.selectionMode === 'single') {
            targetRank = Math.max(1, total - this.selectedLoserRank + 1);
        } else if (this.selectionMode === 'custom' && this.customRanksSelected.length === 1) {
            targetRank = this.customRanksSelected[0];
        } else {
            return false;
        }

        // 꼴찌 당첨: (total - 1)명이 완주하면 남은 1명이 무조건 꼴찌 확정 -> 즉시 종료
        if (targetRank === total) {
            return finishedCount >= total - 1;
        }

        // 그 외 단일 등수(1등, 2등 등): 해당 등수까지 완주자가 나오면 즉시 확정 -> 종료
        return finishedCount >= targetRank;
    }

    // 최적화된 레이스 루프 (조기 승부 확정 + 미완주 시 자동 연장전)
    raceLoop() {
        if (!this.gameRunning) return;
        
        const currentTime = Date.now();
        const deltaTime = Math.min(currentTime - this.lastFrameTime, 50);
        const elapsed = currentTime - this.raceStartTime;
        const overtimeElapsed = Math.max(0, elapsed - CONFIG.RACE_DURATION);
        
        // 정규 시간 초과 후 아직 승부가 안 났으면 연장전 돌입
        if (elapsed >= CONFIG.RACE_DURATION && !this.isOvertime) {
            this.isOvertime = true;
            this.renderer.setOvertimeUI(true);
        }

        const progress = Math.min(100, (elapsed / CONFIG.RACE_DURATION) * 100);
        const timeLeft = Math.max(0, (CONFIG.RACE_DURATION - elapsed) / 1000);
        
        this.lastFrameTime = currentTime;
        
        // HUD 업데이트
        this.renderer.updateProgress(progress);
        this.renderer.updateTimeDisplay(timeLeft, this.isOvertime, overtimeElapsed / 1000);
        if (currentTime - this.lastRankingUpdate >= 100) {
            this.renderer.updateRankings(this.players);
            this.lastRankingUpdate = currentTime;
        }
        
        // 연장전에는 완주를 돕기 위해 속도 1.35배 가속
        const speedScale = this.isOvertime ? 1.35 : 1.0;

        // 플레이어 위치 업데이트
        for (let i = 0; i < this.players.length; i++) {
            this.players[i].updatePosition(deltaTime * speedScale, this.players, this.renderer.trackPath, currentTime);
        }
        
        // 밀어내기 & 추월 처리
        this.preventOverlap(this.players);
        
        // GPU translate3d 시각적 업데이트
        for (let i = 0; i < this.players.length; i++) {
            this.players[i].updateVisual(this.renderer.trackPath);
        }
        
        // 승부 확정 체크 (조기 종료 또는 최대 연장시간 초과 시 종료)
        if (this.isRaceDecided() || (this.isOvertime && overtimeElapsed >= this.MAX_OVERTIME_MS)) {
            this.renderer.updateRankings(this.players);
            this.endRace();
            return;
        }
        
        this.rafId = requestAnimationFrame(() => this.raceLoop());
    }

    clearEventTimers() {
        this.eventTimers.forEach(id => clearTimeout(id));
        this.eventTimers = [];
    }

    scheduleEvents() {
        this.clearEventTimers();
        CONFIG.EVENT_TIMES.forEach(eventTime => {
            const id = setTimeout(() => {
                if (this.gameRunning) {
                    this.eventSystem.triggerRandomEvent(this.players);
                }
            }, eventTime);
            this.eventTimers.push(id);
        });
    }

    endRace() {
        this.gameRunning = false;
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        this.clearEventTimers();
        
        // 미완주 플레이어 처리 및 스킬 타이머 정리
        this.players.forEach(player => {
            player.clearStatusTimers();
            if (!player.finished) {
                player.finished = true;
                player.finishTime = Date.now() + (1 - player.progress) * 1000;
            }
        });
        
        // 최종 순위 계산 (progress 기준)
        const sortedPlayers = [...this.players].sort((a, b) => {
            if (a.finished && b.finished) {
                return a.finishTime - b.finishTime;
            }
            if (a.finished) return -1;
            if (b.finished) return 1;
            return b.progress - a.progress;
        });
        
        // 당첨자 결정 로직
        let winners = [];
        
        if (this.selectionMode === 'single') {
            const loserIndex = sortedPlayers.length - this.selectedLoserRank;
            const winner = sortedPlayers[Math.max(0, loserIndex)];
            if (winner) {
                winners.push({
                    player: winner,
                    rank: this.selectedLoserRank === 1 ? '꼴찌' : `뒤에서 ${this.selectedLoserRank}등`
                });
            }
        } else {
            this.customRanksSelected.forEach(rank => {
                const playerIndex = rank - 1;
                if (playerIndex < sortedPlayers.length) {
                    const player = sortedPlayers[playerIndex];
                    let rankText;
                    if (rank === 1) rankText = '1등';
                    else if (rank === sortedPlayers.length) rankText = '꼴찌';
                    else rankText = `${rank}등`;
                    
                    winners.push({
                        player: player,
                        rank: rankText
                    });
                }
            });
        }
        
        // 결과 공유용 요약 텍스트 & 이미지 카드 데이터 저장
        const winnerLines = winners.map(w => `${w.player.name}(${w.rank})`).join(', ');
        const rankLines = sortedPlayers.map((p, idx) => `${idx + 1}. ${p.name}`).join(' · ');
        this.lastResultSummary = `[커피런 결과]\n당첨자: ${winnerLines}\n전체 순위: ${rankLines}\nhttps://coffeerun.kr`;
        this.lastResultData = {
            winners: winners.map(w => ({
                name: w.player.name,
                rank: w.rank,
                lottieFile: w.player.lottieFile
            })),
            rankings: sortedPlayers.map((p, idx) => ({
                rank: idx + 1,
                name: p.name,
                lottieFile: p.lottieFile,
                isWinner: winners.some(w => w.player === p)
            })),
            playerCount: sortedPlayers.length,
            duration: this.selectedGameDuration,
            timestamp: new Date()
        };

        setTimeout(() => {
            this.renderer.showModernResults(winners, this.selectionMode);
        }, 1000);
        
        console.log('🏁 레이스 종료!');
    }

    // 캔버스 둥근 사각형 헬퍼
    _drawRoundRect(ctx, x, y, w, h, r) {
        ctx.beginPath();
        ctx.moveTo(x + r, y);
        ctx.arcTo(x + w, y, x + w, y + h, r);
        ctx.arcTo(x + w, y + h, x, y + h, r);
        ctx.arcTo(x, y + h, x, y, r);
        ctx.arcTo(x, y, x + w, y, r);
        ctx.closePath();
    }

    // Lottie JSON을 오프스크린 고해상도 Canvas로 1프레임 스냅샷 캡처
    _captureLottieFrame(lottieFile, size = 320) {
        return new Promise((resolve) => {
            if (!lottieFile || typeof lottie === 'undefined') {
                resolve(null);
                return;
            }
            const host = document.createElement('div');
            host.style.cssText = `position:fixed;left:-9999px;top:-9999px;width:${size}px;height:${size}px;pointer-events:none;`;
            document.body.appendChild(host);

            let settled = false;
            let anim = null;
            const done = (result) => {
                if (settled) return;
                settled = true;
                clearTimeout(timer);
                try { if (anim) anim.destroy(); } catch (e) {}
                host.remove();
                resolve(result);
            };

            const timer = setTimeout(() => done(null), 1800);

            try {
                anim = lottie.loadAnimation({
                    container: host,
                    renderer: 'canvas',
                    loop: false,
                    autoplay: false,
                    path: lottieFile,
                    rendererSettings: {
                        clearCanvas: true,
                        dpr: 2
                    }
                });

                anim.addEventListener('DOMLoaded', () => {
                    try {
                        const frame = Math.min(Math.floor((anim.totalFrames || 10) * 0.2), Math.max(0, (anim.totalFrames || 1) - 1));
                        anim.goToAndStop(frame, true);
                        const srcCanvas = host.querySelector('canvas');
                        if (srcCanvas && srcCanvas.width > 0 && srcCanvas.height > 0) {
                            const snap = document.createElement('canvas');
                            snap.width = srcCanvas.width;
                            snap.height = srcCanvas.height;
                            snap.getContext('2d').drawImage(srcCanvas, 0, 0);
                            done(snap);
                            return;
                        }
                    } catch (e) {}
                    done(null);
                });

                anim.addEventListener('data_failed', () => done(null));
            } catch (e) {
                done(null);
            }
        });
    }

    // 1번 시안: 시그니처 블루 3D 가로 2단 결과 공유 PNG 생성
    // 상단(커피런 로고 + 소개문구 + URL) / 좌측(당첨자 + 실제 캐릭터) / 우측(전체 순위)
    async generateResultImageBlob(data) {
        if (document.fonts && document.fonts.ready) {
            try { await document.fonts.ready; } catch (e) {}
        }

        const rankings = data.rankings || [];
        const winners = data.winners || [];

        // 당첨자 + 전체 순위 참가자 모든 Lottie 캐릭터를 중복 제거 후 병렬 캡처
        const uniqueFiles = [...new Set([
            ...winners.map(w => w.lottieFile),
            ...rankings.map(r => r.lottieFile)
        ].filter(Boolean))];
        const snapEntries = await Promise.all(
            uniqueFiles.map(async file => [file, await this._captureLottieFrame(file, 300)])
        );
        const snapMap = new Map(snapEntries);

        const W = 1040;
        const padX = 34;
        const topBarH = 86;
        const rankRowH = rankings.length >= 7 ? 48 : 54;
        const rankGap = rankings.length >= 7 ? 7 : 8;
        const rightContentH = 58 + rankings.length * rankRowH + Math.max(0, rankings.length - 1) * rankGap + 20;

        // 복수 당첨자 2열 카드에 필요한 최소 좌측 높이 계산
        let leftMinH = 380;
        if (winners.length >= 2) {
            const multiRows = Math.ceil(winners.length / 2);
            const perCardH = multiRows >= 3 ? 116 : 142;
            leftMinH = 74 + multiRows * perCardH + Math.max(0, multiRows - 1) * 10 + 52;
        }
        const innerH = Math.max(380, rightContentH, leftMinH);
        const cardPad = 20;
        const cardH = innerH + cardPad * 2;
        const bottomPad = 32;
        const H = topBarH + cardH + bottomPad;

        const scale = 2;
        const canvas = document.createElement('canvas');
        canvas.width = W * scale;
        canvas.height = H * scale;
        const ctx = canvas.getContext('2d');
        ctx.scale(scale, scale);

        const NAVY = '#142557';
        const RED = '#F03647';
        const YELLOW = '#FFE135';
        const FONT_BODY = '"Pretendard Variable", "Malgun Gothic", sans-serif';
        const FONT_TITLE = '"Black Han Sans", "Pretendard Variable", sans-serif';
        const FONT_NUM = '"Outfit", "Pretendard Variable", sans-serif';

        // 1. 시그니처 블루 그라데이션 + 대각선 스트라이프 배경
        const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
        bgGrad.addColorStop(0, '#1E7BFF');
        bgGrad.addColorStop(1, '#0D47C9');
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, W, H);

        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.048)';
        ctx.lineWidth = 20;
        for (let i = -H; i < W + H; i += 48) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i + H, H);
            ctx.stroke();
        }
        ctx.restore();

        // 2. 상단 헤더 (커피런! 로고 + 시그니처 소개문구 + URL 알약)
        const topCenterY = topBarH / 2 + 2;
        ctx.save();
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `400 48px ${FONT_TITLE}`;
        ctx.lineJoin = 'round';
        ctx.lineWidth = 10;
        ctx.strokeStyle = NAVY;
        ctx.fillStyle = NAVY;
        ctx.strokeText('커피런!', padX + 4, topCenterY + 3.5);
        ctx.fillText('커피런!', padX + 4, topCenterY + 3.5);
        ctx.strokeText('커피런!', padX + 4, topCenterY);
        ctx.fillStyle = YELLOW;
        ctx.fillText('커피런!', padX + 4, topCenterY);

        const logoWidth = ctx.measureText('커피런!').width;
        ctx.font = `800 18px ${FONT_BODY}`;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
        ctx.fillText('신개념 커피 내기 레이싱 게임', padX + logoWidth + 20, topCenterY + 3);

        // 우측 URL 알약
        const urlText = 'https://coffeerun.kr';
        ctx.font = `900 21px ${FONT_NUM}`;
        const urlW = ctx.measureText(urlText).width + 38;
        const urlX = W - padX - urlW;
        const urlY = topCenterY - 21;
        this._drawRoundRect(ctx, urlX, urlY, urlW, 42, 21);
        ctx.fillStyle = 'rgba(20, 37, 87, 0.42)';
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.fillStyle = YELLOW;
        ctx.fillText(urlText, urlX + urlW / 2, topCenterY + 1);
        ctx.restore();

        // 3. 메인 화이트 3D 카드
        const cardX = padX;
        const cardY = topBarH;
        const cardW = W - padX * 2;

        this._drawRoundRect(ctx, cardX, cardY + 7, cardW, cardH, 26);
        ctx.fillStyle = NAVY;
        ctx.fill();

        this._drawRoundRect(ctx, cardX, cardY, cardW, cardH, 26);
        ctx.fillStyle = '#F4F8FF';
        ctx.fill();
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = NAVY;
        ctx.stroke();

        // 좌우 2단 분할 (좌 44% 당첨자 + 캐릭터 / 우 56% 전체 순위)
        const colGap = 20;
        const innerW = cardW - cardPad * 2;
        const leftW = Math.round((innerW - colGap) * 0.44);
        const rightW = innerW - colGap - leftW;
        const leftX = cardX + cardPad;
        const rightX = leftX + leftW + colGap;
        const innerY = cardY + cardPad;

        // 4. 좌측: 당첨자 크림 옐로우 카드 + 실제 캐릭터
        this._drawRoundRect(ctx, leftX, innerY, leftW, innerH, 20);
        ctx.fillStyle = '#FFF6CC';
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = NAVY;
        ctx.stroke();

        const leftCX = leftX + leftW / 2;

        // 상단 레드 알약 태그
        const tagLabel = winners.length === 1
            ? `오늘의 커피 당첨 · ${winners[0].rank}`
            : `오늘의 커피 당첨 (${winners.length}명)`;
        ctx.font = `900 14.5px ${FONT_BODY}`;
        const tagW = Math.max(170, ctx.measureText(tagLabel).width + 32);
        const tagY = innerY + 24;
        this._drawRoundRect(ctx, leftCX - tagW / 2, tagY, tagW, 30, 15);
        ctx.fillStyle = RED;
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(tagLabel, leftCX, tagY + 16);

        // 당첨자 영역 렌더링: 단일은 큰 캐릭터 + 큰 이름 / 복수는 2번 시안(2열 화이트 미니 프로필 카드)
        if (winners.length === 1) {
            const charAreaTop = tagY + 40;
            const charAreaH = innerH - 154;
            const charCenterY = charAreaTop + charAreaH / 2;
            const snap = snapMap.get(winners[0].lottieFile);
            const drawSize = Math.min(184, charAreaH);
            if (snap) {
                ctx.drawImage(snap, leftCX - drawSize / 2, charCenterY - drawSize / 2, drawSize, drawSize);
            }

            const nameY = innerY + innerH - 64;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = NAVY;
            ctx.font = `900 36px ${FONT_BODY}`;
            ctx.fillText(winners[0].name, leftCX, nameY, leftW - 32);
        } else {
            const gridPadX = 16;
            const gridTop = tagY + 44;
            const gridBottom = innerY + innerH - 46;
            const gridAvailH = Math.max(120, gridBottom - gridTop);
            const gridW = leftW - gridPadX * 2;
            const gapX = 10;
            const gapY = 10;
            const rows = Math.ceil(winners.length / 2);
            const isOdd = winners.length % 2 === 1;

            const maxCardH = rows === 1 ? 196 : (rows === 2 ? 152 : 118);
            const cardRowH = Math.min(maxCardH, Math.floor((gridAvailH - (rows - 1) * gapY) / rows));
            const totalGridH = rows * cardRowH + (rows - 1) * gapY;
            const startY = gridTop + Math.max(0, (gridAvailH - totalGridH) / 2);
            const halfW = (gridW - gapX) / 2;

            winners.forEach((w, idx) => {
                const row = Math.floor(idx / 2);
                const col = idx % 2;
                const isSpan2 = isOdd && idx === winners.length - 1;
                const cx = leftX + gridPadX + (isSpan2 ? 0 : col * (halfW + gapX));
                const cy = startY + row * (cardRowH + gapY);
                const cw = isSpan2 ? gridW : halfW;
                const ch = cardRowH;

                // 화이트 미니 프로필 카드
                this._drawRoundRect(ctx, cx, cy, cw, ch, 15);
                ctx.fillStyle = '#FFFFFF';
                ctx.fill();
                ctx.lineWidth = 2.5;
                ctx.strokeStyle = '#E5C85E';
                ctx.stroke();

                const snap = snapMap.get(w.lottieFile);

                if (isSpan2) {
                    // 홀수 마지막 카드: 가로 1줄 중앙 정렬 ([등수 뱃지] [캐릭터] [이름])
                    const midY = cy + ch / 2;
                    const cSize = Math.min(72, ch - 18);
                    ctx.font = `900 13px ${FONT_BODY}`;
                    const bW = Math.max(52, ctx.measureText(w.rank).width + 20);
                    ctx.font = `900 20px ${FONT_BODY}`;
                    const nW = Math.min(ctx.measureText(w.name).width, cw - bW - cSize - 56);
                    const totalContentW = bW + 12 + cSize + 10 + nW;
                    let curX = cx + (cw - totalContentW) / 2;

                    this._drawRoundRect(ctx, curX, midY - 13, bW, 26, 13);
                    ctx.fillStyle = RED;
                    ctx.fill();
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.font = `900 13px ${FONT_BODY}`;
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillText(w.rank, curX + bW / 2, midY + 0.5);
                    curX += bW + 12;

                    if (snap) {
                        ctx.drawImage(snap, curX, midY - cSize / 2, cSize, cSize);
                    }
                    curX += cSize + 10;

                    ctx.textAlign = 'left';
                    ctx.font = `900 20px ${FONT_BODY}`;
                    ctx.fillStyle = NAVY;
                    ctx.fillText(w.name, curX, midY + 1, cw - (curX - cx) - 14);
                } else {
                    // 2열 세로 카드: 상단 레드 등수 뱃지 + 중앙 캐릭터 + 하단 이름
                    const cardCX = cx + cw / 2;
                    ctx.font = `900 12px ${FONT_BODY}`;
                    const bW = Math.max(48, ctx.measureText(w.rank).width + 18);
                    const bH = 22;
                    const bY = cy + 9;
                    this._drawRoundRect(ctx, cardCX - bW / 2, bY, bW, bH, 11);
                    ctx.fillStyle = RED;
                    ctx.fill();
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'middle';
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillText(w.rank, cardCX, bY + bH / 2 + 0.5);

                    const nameY = cy + ch - 18;
                    const charTop = bY + bH + 4;
                    const charBot = nameY - 14;
                    const cSize = Math.max(36, Math.min(76, charBot - charTop));
                    if (snap) {
                        ctx.drawImage(snap, cardCX - cSize / 2, (charTop + charBot) / 2 - cSize / 2, cSize, cSize);
                    }

                    ctx.font = `900 ${ch >= 130 ? 18 : 15.5}px ${FONT_BODY}`;
                    ctx.fillStyle = NAVY;
                    ctx.fillText(w.name, cardCX, nameY, cw - 16);
                }
            });
        }

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = `800 15.5px ${FONT_BODY}`;
        ctx.fillStyle = '#7A5912';
        ctx.fillText(winners.length > 1 ? '커피 한 잔씩 부탁드려요!' : '커피 한 잔 부탁드려요!', leftCX, innerY + innerH - 24);

        // 5. 우측: 전체 순위 화이트 카드
        this._drawRoundRect(ctx, rightX, innerY, rightW, innerH, 20);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#D5E2F8';
        ctx.stroke();

        // 우측 헤더
        const dt = data.timestamp instanceof Date ? data.timestamp : new Date();
        const pad2 = n => String(n).padStart(2, '0');
        const dateStr = `${dt.getFullYear()}.${pad2(dt.getMonth() + 1)}.${pad2(dt.getDate())} ${pad2(dt.getHours())}:${pad2(dt.getMinutes())}`;

        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.font = `900 18px ${FONT_BODY}`;
        ctx.fillStyle = NAVY;
        ctx.fillText('전체 순위', rightX + 20, innerY + 28);

        ctx.textAlign = 'right';
        ctx.font = `700 13px ${FONT_BODY}`;
        ctx.fillStyle = '#6B82B0';
        ctx.fillText(`${data.playerCount}명 · ${data.duration}초 · ${dateStr}`, rightX + rightW - 20, innerY + 28);

        // 구분선
        ctx.beginPath();
        ctx.moveTo(rightX + 18, innerY + 46);
        ctx.lineTo(rightX + rightW - 18, innerY + 46);
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = '#E6EEF9';
        ctx.stroke();

        // 전체 순위 행 (세로 1열로 깔끔하게, 중앙 수직 정렬)
        const listW = rightW - 36;
        const listX = rightX + 18;
        const totalRowsH = rankings.length * rankRowH + Math.max(0, rankings.length - 1) * rankGap;
        const availH = innerH - 64;
        const listStartY = innerY + 54 + Math.max(0, (availH - totalRowsH) / 2);

        rankings.forEach((item, idx) => {
            const ry = listStartY + idx * (rankRowH + rankGap);

            this._drawRoundRect(ctx, listX, ry, listW, rankRowH, 12);
            ctx.fillStyle = item.isWinner ? '#FFF1F2' : '#F8FAFF';
            ctx.fill();
            ctx.lineWidth = item.isWinner ? 2 : 1.5;
            ctx.strokeStyle = item.isWinner ? '#FDA4AF' : '#E4EEFA';
            ctx.stroke();

            // 순위 번호 배지
            const bSize = rankRowH >= 50 ? 30 : 26;
            const bx = listX + 12;
            const by = ry + (rankRowH - bSize) / 2;
            this._drawRoundRect(ctx, bx, by, bSize, bSize, 9);
            if (item.rank === 1) ctx.fillStyle = '#FFE135';
            else if (item.rank === 2) ctx.fillStyle = '#E2E8F0';
            else if (item.rank === 3) ctx.fillStyle = '#FDBA74';
            else ctx.fillStyle = '#E8F0FE';
            ctx.fill();

            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.font = `900 ${rankRowH >= 50 ? 15 : 13.5}px ${FONT_NUM}`;
            ctx.fillStyle = NAVY;
            ctx.fillText(String(item.rank), bx + bSize / 2, by + bSize / 2 + 0.5);

            // 참가자 캐릭터 썸네일 (순위 배지 바로 옆)
            const miniCharSize = rankRowH >= 52 ? 36 : 32;
            const miniCharX = bx + bSize + 10;
            const miniCharY = ry + (rankRowH - miniCharSize) / 2;
            const rowSnap = snapMap.get(item.lottieFile);
            if (rowSnap) {
                ctx.drawImage(rowSnap, miniCharX, miniCharY, miniCharSize, miniCharSize);
            }

            // 참가자 이름
            ctx.textAlign = 'left';
            ctx.font = `800 ${rankRowH >= 52 ? 17.5 : 16}px ${FONT_BODY}`;
            ctx.fillStyle = item.isWinner ? '#9F1239' : NAVY;
            const nameX = miniCharX + miniCharSize + 8;
            const maxNameW = (listX + listW) - nameX - (item.isWinner ? 78 : 16);
            ctx.fillText(item.name, nameX, ry + rankRowH / 2 + 0.5, maxNameW);

            // 당첨 배지
            if (item.isWinner) {
                const pw = 54;
                const ph = 24;
                const px = listX + listW - pw - 12;
                const py = ry + (rankRowH - ph) / 2;
                this._drawRoundRect(ctx, px, py, pw, ph, 12);
                ctx.fillStyle = RED;
                ctx.fill();
                ctx.textAlign = 'center';
                ctx.font = `900 12px ${FONT_BODY}`;
                ctx.fillStyle = '#FFFFFF';
                ctx.fillText('당첨', px + pw / 2, py + ph / 2 + 0.5);
            }
        });

        return new Promise((resolve, reject) => {
            canvas.toBlob(blob => {
                if (blob) resolve(blob);
                else reject(new Error('이미지 생성에 실패했습니다.'));
            }, 'image/png');
        });
    }

    async shareResult() {
        const data = this.lastResultData || {
            winners: [{ name: '김준하', rank: '꼴찌' }],
            rankings: [
                { rank: 1, name: '박민수', isWinner: false },
                { rank: 2, name: '이서연', isWinner: false },
                { rank: 3, name: '정우진', isWinner: false },
                { rank: 4, name: '김준하', isWinner: true }
            ],
            playerCount: 4,
            duration: 20,
            timestamp: new Date()
        };

        try {
            const blob = await this.generateResultImageBlob(data);
            if (this.lastShareImageUrl) {
                URL.revokeObjectURL(this.lastShareImageUrl);
            }
            this.lastShareImageBlob = blob;
            this.lastShareImageUrl = URL.createObjectURL(blob);

            const img = document.getElementById('sharePreviewImg');
            const status = document.getElementById('shareImageStatus');
            const nativeBtn = document.getElementById('shareNativeBtn');
            const modal = document.getElementById('shareImageModal');

            if (img) img.src = this.lastShareImageUrl;
            if (status) status.textContent = '';

            // 파일 공유 지원 여부 확인 (모바일/지원 브라우저에서는 '공유하기' 버튼 표시)
            let canNativeFileShare = false;
            try {
                const testFile = new File([blob], 'coffeerun-result.png', { type: 'image/png' });
                canNativeFileShare = !!(navigator.canShare && navigator.canShare({ files: [testFile] }));
            } catch (e) {
                canNativeFileShare = false;
            }
            if (nativeBtn) {
                nativeBtn.style.display = canNativeFileShare ? 'inline-flex' : 'none';
                nativeBtn.style.alignItems = 'center';
                nativeBtn.style.justifyContent = 'center';
            }

            if (modal) modal.classList.add('show');
        } catch (err) {
            console.error('결과 이미지 생성 오류:', err);
        }
    }

    async nativeShareResultImage() {
        if (!this.lastShareImageBlob) return;
        const status = document.getElementById('shareImageStatus');
        try {
            const file = new File([this.lastShareImageBlob], 'coffeerun-result.png', { type: 'image/png' });
            await navigator.share({
                title: '커피런 레이스 결과',
                text: '신개념 커피 내기 레이싱 게임 — https://coffeerun.kr',
                files: [file]
            });
            if (status) status.textContent = '공유를 완료했어요!';
        } catch (err) {
            if (err && err.name !== 'AbortError' && status) {
                status.textContent = '공유에 실패했어요. 이미지 복사나 저장을 이용해 주세요.';
            }
        }
    }

    async copyResultImage() {
        if (!this.lastShareImageBlob) return;
        const status = document.getElementById('shareImageStatus');
        try {
            if (navigator.clipboard && window.ClipboardItem) {
                await navigator.clipboard.write([
                    new ClipboardItem({ 'image/png': this.lastShareImageBlob })
                ]);
                if (status) status.textContent = '이미지가 복사되었어요! 카톡·슬랙에 바로 붙여넣기(Ctrl+V) 해보세요.';
            } else {
                if (status) status.textContent = '이 브라우저는 이미지 복사를 지원하지 않아요. 이미지 저장을 이용해 주세요.';
            }
        } catch (err) {
            console.warn('이미지 복사 실패:', err);
            if (status) status.textContent = '이미지 복사에 실패했어요. 이미지 저장 버튼을 이용해 주세요.';
        }
    }

    downloadResultImage() {
        if (!this.lastShareImageUrl) return;
        const dt = new Date();
        const pad2 = n => String(n).padStart(2, '0');
        const filename = `coffeerun-${dt.getFullYear()}${pad2(dt.getMonth() + 1)}${pad2(dt.getDate())}-${pad2(dt.getHours())}${pad2(dt.getMinutes())}.png`;
        const a = document.createElement('a');
        a.href = this.lastShareImageUrl;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        a.remove();
        const status = document.getElementById('shareImageStatus');
        if (status) status.textContent = '결과 이미지를 저장했어요!';
    }

    closeShareImageModal() {
        const modal = document.getElementById('shareImageModal');
        if (modal) modal.classList.remove('show');
    }

    // 페이지 새로고침 없이 깔끔하게 리셋 (입력해둔 참가자 이름 및 설정 보존!)
    resetGame() {
        this.gameRunning = false;
        this.isOvertime = false;
        this.renderer.setOvertimeUI(false);
        if (this.rafId) {
            cancelAnimationFrame(this.rafId);
            this.rafId = null;
        }
        this.clearEventTimers();

        // 레이스 플레이어 타이머 및 Lottie 정리
        this.players.forEach(player => {
            player.clearStatusTimers();
            if (player.lottieAnimation && typeof player.lottieAnimation.destroy === 'function') {
                player.lottieAnimation.destroy();
                player.lottieAnimation = null;
            }
            player.element = null;
            player.nameElement = null;
        });
        this.players = [];

        this.renderer.destroyResultAnimations();
        this.eventSystem.reset();
        this.playerOvertakeCooldowns.clear();

        if (this.loadingAnimation) {
            this.loadingAnimation.destroy();
            this.loadingAnimation = null;
        }

        const loadingOverlay = document.getElementById('loadingOverlay');
        if (loadingOverlay) loadingOverlay.classList.remove('show');

        const raceTrack = document.getElementById('raceTrack');
        if (raceTrack) raceTrack.innerHTML = '';

        document.body.classList.remove('in-race');
        document.getElementById('resultOverlay').style.display = 'none';
        document.querySelector('.setup-container').style.display = 'block';
        document.getElementById('raceContainer').style.display = 'none';

        const progressFill = document.getElementById('progressFill');
        const timeLeft = document.getElementById('timeLeft');
        if (progressFill) progressFill.style.width = '0%';
        if (timeLeft) timeLeft.textContent = `${this.selectedGameDuration}.0s`;
    }


    // 🗑️ 복잡한 간격 관련 함수들 모두 제거
    // initializeSpacing, startRealtimeSpacingSystem, checkAndAdjustSpacing,
    // countCrowdedPlayers, executeSpacingAdjustment, stopRealtimeSpacingSystem 등

    // 기존 UI 관련 함수들 (변경 없음)
    initializeUI() {
        this.cleanupResources();
        //console.log('Available Lottie files:', CONFIG.LOTTIE_FILES);
        this.shuffledLottieFiles = [...CONFIG.LOTTIE_FILES].sort(() => Math.random() - 0.5);
        //console.log('Shuffled Lottie files:', this.shuffledLottieFiles);
        this.updatePlayerInputs();
    }

    setupPlayerCountSelector() {
        const setupContainer = document.querySelector('.setup-container');
        if (!setupContainer) return;

        setupContainer.addEventListener('click', (e) => {
            const countBtn = e.target.closest('.count-btn');
            if (countBtn) {
                const count = parseInt(countBtn.dataset.count);
                this.selectedPlayerCount = count;
                
                document.querySelectorAll('.count-btn').forEach(btn => btn.classList.remove('active'));
                countBtn.classList.add('active');
                
                this.updatePlayerInputs();
                this.updateCustomRankSelector();
            }
        });
    }

    setupLoserRankSelector() {
        const setupContainer = document.querySelector('.setup-container');
        if (!setupContainer) return;

        setupContainer.addEventListener('click', (e) => {
            const rankBtn = e.target.closest('.rank-btn');
            if (rankBtn) {
                document.querySelectorAll('.rank-btn').forEach(btn => btn.classList.remove('active'));
                rankBtn.classList.add('active');
                
                const type = rankBtn.dataset.type;
                const customSelector = document.getElementById('customRankSelector');
                
                if (type === 'custom') {
                    this.selectionMode = 'custom';
                    if (typeof showCustomRanks === 'function') {
                        showCustomRanks();
                    } else {
                        this.openCustomRanksModal();
                    }
                } else {
                    this.selectionMode = 'single';
                    this.selectedLoserRank = parseInt(rankBtn.dataset.rank);
                    if (customSelector) {
                        customSelector.style.display = 'none';
                    }
                    this.customRanksSelected = [];
                }
            }
        });
    }

    openCustomRanksModal() {
        this.updateRankSelectionGrid();
        const modal = document.getElementById('customRanksModal');
        if (modal) {
            modal.classList.add('show');
            document.body.style.overflow = 'hidden';
        }
    }

    updateRankSelectionGrid() {
        const grid = document.getElementById('rankSelectionGrid');
        if (!grid) return;
        
        grid.innerHTML = '';
        
        for (let i = 1; i <= this.selectedPlayerCount; i++) {
            const item = document.createElement('div');
            item.className = 'rank-selection-item';
            item.dataset.rank = i;
            
            let rankText;
            if (i === 1) rankText = '1등';
            else if (i === this.selectedPlayerCount) rankText = '꼴찌';
            else rankText = `${i}등`;
            
            item.textContent = rankText;
            
            if (this.customRanksSelected.includes(i)) {
                item.classList.add('selected');
            }
            
            item.addEventListener('click', function() {
                this.classList.toggle('selected');
            });
            
            grid.appendChild(item);
        }
    }

    confirmCustomSelection() {
        const selectedItems = document.querySelectorAll('.rank-selection-item.selected');
        
        if (selectedItems.length === 0) {
            alert('최소 1개 이상의 등수를 선택해주세요!');
            return;
        }
        
        const selectedRanks = Array.from(selectedItems).map(item => parseInt(item.dataset.rank));
        this.customRanksSelected = selectedRanks;
        this.selectionMode = 'custom';
        
        const customBtn = document.querySelector('.rank-btn[data-type="custom"]');
        if (customBtn) {
            const count = selectedRanks.length;
            customBtn.textContent = `기타(${count})`;
        }
        
        this.closeModal('customRanksModal');
    }

    cancelCustomSelection() {
        this.selectionMode = 'single';
        this.customRanksSelected = [];
        
        document.querySelectorAll('.rank-btn').forEach(btn => btn.classList.remove('active'));
        document.querySelector('.rank-btn[data-rank="1"]').classList.add('active');
        this.selectedLoserRank = 1;
        
        const customBtn = document.querySelector('.rank-btn[data-type="custom"]');
        if (customBtn) {
            customBtn.textContent = '기타';
        }
        
        this.closeModal('customRanksModal');
    }

    closeModal(modalId) {
        const modal = document.getElementById(modalId);
        if (modal) {
            modal.classList.remove('show');
            document.body.style.overflow = 'auto';
        }
    }

    updateCustomRankSelector() {
        //console.log('Custom rank selector updated for', this.selectedPlayerCount, 'players');
    }

    setupResizeHandler() {
        window.addEventListener('resize', () => {
            if (this.gameRunning && this.renderer.trackPath) {
                this.renderer.calculateTrackPath();
                this.players.forEach(p => {
                    if (p.element) {
                        p.element.style.width = this.renderer.trackPath.vehicleSize + 'px';
                        p.element.style.height = this.renderer.trackPath.vehicleSize + 'px';
                    }
                    p.updateVisual(this.renderer.trackPath);
                });
            }
        });
    }

    updatePlayerInputs() {
        const playerInputsContainer = document.getElementById('playerInputs');
        if (!playerInputsContainer) return;

        // 이미 생성된 입력 칸이 있으면 DOM을 재생성하지 않고 표시 여부만 전환 (입력된 이름 보존)
        const existingInputs = playerInputsContainer.querySelectorAll('.player-input');
        if (existingInputs.length === CONFIG.MAX_PLAYERS) {
            existingInputs.forEach((el, i) => {
                el.classList.toggle('hidden', i >= this.selectedPlayerCount);
            });
            return;
        }

        playerInputsContainer.innerHTML = '';

        for (let i = 0; i < CONFIG.MAX_PLAYERS; i++) {
            const playerInput = document.createElement('div');
            playerInput.className = 'player-input';

            if (i >= this.selectedPlayerCount) {
                playerInput.classList.add('hidden');
            }

            const inputEl = document.createElement('input');
            inputEl.type = 'text';
            inputEl.placeholder = `참가자 ${i + 1}`;
            inputEl.maxLength = 12;
            inputEl.value = this.playerNames[i] || '';
            inputEl.addEventListener('input', (e) => {
                this.playerNames[i] = e.target.value;
            });

            const lottiePreview = document.createElement('div');
            lottiePreview.className = 'lottie-preview';
            lottiePreview.id = `preview-${i}`;
            lottiePreview.title = '클릭해서 캐릭터 변경';
            lottiePreview.addEventListener('click', (e) => {
                e.stopPropagation();
                this.openCharacterPicker(i);
            });

            playerInput.appendChild(inputEl);
            playerInput.appendChild(lottiePreview);
            playerInputsContainer.appendChild(playerInput);

            if (i < this.shuffledLottieFiles.length) {
                this.loadLottiePreview(lottiePreview, this.shuffledLottieFiles[i], i);
            }
        }
    }

    // 캐릭터 픽창 열기 (다른 활성 참가자와 중복 선택 불가)
    openCharacterPicker(slotIndex) {
        if (slotIndex >= this.selectedPlayerCount) return;
        this.activePickerSlot = slotIndex;
        const modal = document.getElementById('characterPickerModal');
        const grid = document.getElementById('characterPickerGrid');
        const title = document.getElementById('characterPickerTitle');
        if (!modal || !grid) return;

        this.destroyPickerAnimations();
        grid.innerHTML = '';

        const slotName = (this.playerNames[slotIndex] || '').trim() || `참가자 ${slotIndex + 1}`;
        if (title) title.textContent = `${slotName} 캐릭터 선택`;

        // 현재 활성 참가자(0 .. selectedPlayerCount-1)가 사용 중인 캐릭터 맵
        const takenBy = new Map();
        for (let i = 0; i < this.selectedPlayerCount; i++) {
            if (i === slotIndex) continue;
            const f = this.shuffledLottieFiles[i];
            const owner = (this.playerNames[i] || '').trim() || `참가자 ${i + 1}`;
            takenBy.set(f, owner);
        }

        const currentFile = this.shuffledLottieFiles[slotIndex];

        CONFIG.LOTTIE_FILES.forEach((file) => {
            const isCurrent = file === currentFile;
            const owner = takenBy.get(file);
            const isTaken = Boolean(owner);

            const card = document.createElement('button');
            card.type = 'button';
            card.className = 'char-pick-card';
            if (isCurrent) card.classList.add('current');
            if (isTaken) {
                card.classList.add('taken');
                card.disabled = true;
            }

            const lottieBox = document.createElement('div');
            lottieBox.className = 'char-pick-lottie';
            card.appendChild(lottieBox);

            const tag = document.createElement('span');
            tag.className = 'char-pick-tag';
            tag.textContent = isCurrent ? '선택됨' : (isTaken ? `${owner}` : '선택');
            card.appendChild(tag);

            if (!isTaken) {
                card.addEventListener('click', () => {
                    this.selectPlayerCharacter(slotIndex, file);
                });
            }

            grid.appendChild(card);

            if (typeof lottie !== 'undefined') {
                try {
                    const anim = lottie.loadAnimation({
                        container: lottieBox,
                        renderer: 'svg',
                        loop: true,
                        autoplay: true,
                        path: file
                    });
                    anim.setSpeed(1.3);
                    this.pickerAnimations.push(anim);
                } catch (e) {}
            }
        });

        modal.classList.add('show');
        document.body.style.overflow = 'hidden';
    }

    selectPlayerCharacter(slotIndex, chosenFile) {
        const currentFile = this.shuffledLottieFiles[slotIndex];
        if (currentFile !== chosenFile) {
            // 비활성 슬롯에 chosenFile이 이미 들어있다면 스왑해서 전체 배열 중복 방지
            const existingIdx = this.shuffledLottieFiles.indexOf(chosenFile);
            if (existingIdx !== -1) {
                this.shuffledLottieFiles[existingIdx] = currentFile;
                const otherPreview = document.getElementById(`preview-${existingIdx}`);
                if (otherPreview) {
                    this.loadLottiePreview(otherPreview, currentFile, existingIdx);
                }
            }
            this.shuffledLottieFiles[slotIndex] = chosenFile;
            const preview = document.getElementById(`preview-${slotIndex}`);
            if (preview) {
                this.loadLottiePreview(preview, chosenFile, slotIndex);
            }
        }
        this.closeCharacterPicker();
    }

    destroyPickerAnimations() {
        this.pickerAnimations.forEach(anim => {
            try { anim.destroy(); } catch (e) {}
        });
        this.pickerAnimations = [];
    }

    closeCharacterPicker() {
        this.destroyPickerAnimations();
        const modal = document.getElementById('characterPickerModal');
        if (modal) modal.classList.remove('show');
        document.body.style.overflow = 'auto';
        this.activePickerSlot = null;
    }

    loadLottiePreview(container, lottieFile, slotIndex = null) {
        if (slotIndex !== null && this.previewAnimations.has(slotIndex)) {
            try { this.previewAnimations.get(slotIndex).destroy(); } catch (e) {}
            this.previewAnimations.delete(slotIndex);
        }
        container.innerHTML = '';
        
        if (typeof lottie === 'undefined') {
            console.warn('Lottie library not loaded');
            return;
        }
        
        try {
            const animation = lottie.loadAnimation({
                container: container,
                renderer: 'svg',
                loop: true,
                autoplay: true,
                path: lottieFile
            });
            if (slotIndex !== null) {
                this.previewAnimations.set(slotIndex, animation);
            }
            
            const playerInput = container.closest('.player-input');
            if (playerInput && !playerInput.dataset.hoverBound) {
                playerInput.dataset.hoverBound = '1';
                playerInput.addEventListener('mouseenter', () => {
                    const anim = this.previewAnimations.get(slotIndex);
                    if (anim) anim.setSpeed(2.4);
                });
                playerInput.addEventListener('mouseleave', () => {
                    const anim = this.previewAnimations.get(slotIndex);
                    if (anim) anim.setSpeed(1.5);
                });
            }
            
            animation.addEventListener('config_ready', () => {
                animation.setSpeed(1.5);
            });
            
            animation.addEventListener('data_failed', (error) => {
                console.error('❌ Lottie preview failed to load:', lottieFile, error);
                container.innerHTML = '';
            });
            
        } catch (error) {
            console.error('Error loading Lottie preview:', error);
            container.innerHTML = '';
        }
    }
}
