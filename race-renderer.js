// race-renderer.js - baseProgress 기준 순위 표시로 수정

class RaceRenderer {
    constructor() {
        this.trackPath = null;
        this.rankingNodes = new Map();
        this.resultAnimations = [];
    }

    destroyResultAnimations() {
        this.resultAnimations.forEach(anim => {
            try { anim.destroy(); } catch (e) {}
        });
        this.resultAnimations = [];
    }

    // 기존 함수들은 그대로 유지...
    
    drawDebugPath() {
        const debugPath = document.getElementById('debugPath');
        if (!debugPath || !this.trackPath) return;
        
        debugPath.innerHTML = '';
        
        const path = this.trackPath;
        
        const topLine = document.createElement('div');
        topLine.className = 'debug-line debug-top';
        topLine.style.cssText = `
            position: absolute;
            left: ${path.margin}px;
            top: ${path.margin}px;
            width: ${path.width}px;
            height: 2px;
            background: black;
            z-index: 50;
        `;
        debugPath.appendChild(topLine);
        
        const rightLine = document.createElement('div');
        rightLine.className = 'debug-line debug-right';
        rightLine.style.cssText = `
            position: absolute;
            left: ${path.margin + path.width}px;
            top: ${path.margin}px;
            width: 2px;
            height: ${path.height}px;
            background: black;
            z-index: 50;
        `;
        debugPath.appendChild(rightLine);
        
        const bottomLine = document.createElement('div');
        bottomLine.className = 'debug-line debug-bottom';
        bottomLine.style.cssText = `
            position: absolute;
            left: ${path.margin}px;
            top: ${path.margin + path.height}px;
            width: ${path.width}px;
            height: 2px;
            background: black;
            z-index: 50;
        `;
        debugPath.appendChild(bottomLine);
        
        const leftLine = document.createElement('div');
        leftLine.className = 'debug-line debug-left';
        leftLine.style.cssText = `
            position: absolute;
            left: ${path.margin}px;
            top: ${path.margin}px;
            width: 2px;
            height: ${path.height}px;
            background: black;
            z-index: 50;
        `;
        debugPath.appendChild(leftLine);
        
        const pathInfo = document.createElement('div');
        pathInfo.style.cssText = `
            position: absolute;
            top: 10px;
            right: 10px;
            
            color: white;
            padding: 5px;
            font-size: 10px;
            border-radius: 3px;
            z-index: 60;
        `;
        debugPath.appendChild(pathInfo);
    }

    loadLottieAnimation(player) {
        if (typeof lottie === 'undefined') {
            console.warn('Lottie library not loaded');
            return;
        }
        
        //console.log('Loading Lottie animation for:', player.name, 'File:', player.lottieFile);
        
        try {
            player.lottieAnimation = lottie.loadAnimation({
                container: player.element,
                renderer: 'svg',
                loop: true,
                autoplay: true,
                path: player.lottieFile
            });
            
            player.lottieAnimation.addEventListener('config_ready', () => {
                //console.log('Lottie animation loaded successfully for:', player.name);
                player.lottieAnimation.setSpeed(1.5);
            });
            
            player.lottieAnimation.addEventListener('data_failed', (error) => {
                console.error('Lottie animation failed for:', player.name, error);
            });
            
        } catch (error) {
            console.error('Error creating Lottie animation for:', player.name, error);
        }
    }

    calculateTrackPath() {
        const track = document.getElementById('raceTrack');
        const rect = track.getBoundingClientRect();
        
        const trackBorderElement = track.querySelector('.track-border');
        const computedStyle = window.getComputedStyle(trackBorderElement);
        const borderWidth = parseFloat(computedStyle.borderWidth) || parseFloat(computedStyle.borderTopWidth);
        
        const pathMargin = borderWidth / 2;
        const pathWidth = rect.width - (pathMargin * 2);
        const pathHeight = rect.height - (pathMargin * 2);
        const perimeter = (pathWidth + pathHeight) * 2;
        
        const isMobile = window.innerWidth <= 768;
        const minDim = Math.min(window.innerWidth, window.innerHeight);
        // PC와 아이패드 사이 적정 크기 (80px 기준, 좁은 모바일만 56~80px 보정)
        const vehicleSize = Math.round(Math.max(56, Math.min(80, minDim * 0.105)));

        this.trackPath = {
            width: pathWidth,
            height: pathHeight,
            margin: pathMargin,
            borderWidth: borderWidth,
            perimeter: perimeter,
            topRatio: pathWidth / perimeter,
            rightRatio: pathHeight / perimeter,
            bottomRatio: pathWidth / perimeter,
            leftRatio: pathHeight / perimeter,
            vehicleSize: vehicleSize,
            isMobile: isMobile
        };
        
        return this.trackPath;
    }

    setupRaceTrack(players) {
        const raceContainer = document.getElementById('raceContainer');
        const setupContainer = document.querySelector('.setup-container');
        
        if (setupContainer) setupContainer.style.display = 'none';
        if (raceContainer) raceContainer.style.display = 'block';
        
        let raceTrack = document.getElementById('raceTrack');
        if (!raceTrack) {
            raceTrack = document.createElement('div');
            raceTrack.id = 'raceTrack';
            raceTrack.className = 'race-track';
            raceContainer.appendChild(raceTrack);
        }
        
        raceTrack.innerHTML = '';
        
        this.rankingNodes.clear();
        this.setupTrackElements(raceTrack);
        this.calculateTrackPath();
        this.drawDebugPath();
        
        players.forEach(player => {
            this.createPlayerElements(raceTrack, player);
        });
        this.initRankingNodes(players);
    }

    setupTrackElements(raceTrack) {
        const trackBorder = document.createElement('div');
        trackBorder.className = 'track-border';
        raceTrack.appendChild(trackBorder);
        
        const centerField = document.createElement('div');
        centerField.className = 'track-inner';
        raceTrack.appendChild(centerField);

        const finishGate = document.createElement('div');
        finishGate.className = 'start-finish-gate';
        raceTrack.appendChild(finishGate);
        
        const debugPath = document.createElement('div');
        debugPath.className = 'debug-path';
        debugPath.id = 'debugPath';
        raceTrack.appendChild(debugPath);
        
        const centerStage = document.createElement('div');
        centerStage.className = 'center-stage';

        const trackEventNotification = document.createElement('div');
        trackEventNotification.className = 'event-notification';
        trackEventNotification.id = 'trackEventNotification';
        centerStage.appendChild(trackEventNotification);

        const centerRankings = document.createElement('div');
        centerRankings.className = 'center-rankings';
        centerRankings.id = 'centerRankings';
        centerRankings.style.opacity = '0';
        centerRankings.style.transition = 'opacity 0.25s ease';
        centerRankings.innerHTML = `
            <div class="clipboard-clip" aria-hidden="true"></div>
            <div class="clipboard-paper">
                <div class="rankings-head">
                    <h3>실시간 기록표</h3>
                </div>
                <div id="centerRankingList"></div>
            </div>
        `;
        centerStage.appendChild(centerRankings);
        raceTrack.appendChild(centerStage);
    }

    createPlayerElements(raceTrack, player) {
        const vehicleSize = this.trackPath.vehicleSize;
        
        const vehicle = document.createElement('div');
        vehicle.className = 'vehicle lottie-container moving';
        vehicle.style.width = vehicleSize + 'px';
        vehicle.style.height = vehicleSize + 'px';
        
        const playerName = document.createElement('div');
        playerName.className = 'player-name';
        playerName.textContent = player.name;
        
        raceTrack.appendChild(vehicle);
        raceTrack.appendChild(playerName);
        
        player.element = vehicle;
        player.nameElement = playerName;
        
        this.loadLottieAnimation(player);
        player.updateVisual(this.trackPath);
    }

    initRankingNodes(players) {
        const centerRankingList = document.getElementById('centerRankingList');
        if (!centerRankingList) return;

        centerRankingList.innerHTML = '';
        this.rankingNodes.clear();

        players.forEach((player, index) => {
            const rankItem = document.createElement('div');
            rankItem.className = 'ranking-item';

            const rankNumber = document.createElement('span');
            rankNumber.className = 'rank-number';
            rankNumber.textContent = index + 1;

            const rankName = document.createElement('span');
            rankName.className = 'rank-name';
            rankName.textContent = player.name;

            const rankProgress = document.createElement('span');
            rankProgress.className = 'rank-progress';
            rankProgress.textContent = '0%';

            rankItem.appendChild(rankNumber);
            rankItem.appendChild(rankName);
            rankItem.appendChild(rankProgress);
            centerRankingList.appendChild(rankItem);

            this.rankingNodes.set(player, {
                item: rankItem,
                num: rankNumber,
                progress: rankProgress
            });
        });
    }

    updateProgress(percentage) {
        const progressFill = document.getElementById('progressFill');
        if (progressFill) {
            progressFill.style.width = Math.min(percentage, 100) + '%';
        }
    }

    setOvertimeUI(active) {
        const timeBox = document.querySelector('.time-display');
        const timeLabel = document.querySelector('.time-display .time-label');
        const progressFill = document.getElementById('progressFill');
        if (timeBox) timeBox.classList.toggle('overtime', active);
        if (timeLabel) timeLabel.textContent = active ? '추가 연장' : '남은 시간';
        if (progressFill) progressFill.classList.toggle('overtime', active);
    }

    updateTimeDisplay(timeLeft, isOvertime = false, overtimeSec = 0) {
        const timeDisplay = document.getElementById('timeLeft');
        if (!timeDisplay) return;

        if (isOvertime) {
            timeDisplay.textContent = `+${overtimeSec.toFixed(1)}s`;
            timeDisplay.style.color = '#FFE135';
            return;
        }

        timeDisplay.textContent = timeLeft.toFixed(1) + 's';
        if (timeLeft <= 5) {
            timeDisplay.style.color = '#FF6B78';
        } else if (timeLeft <= 10) {
            timeDisplay.style.color = '#FFA800';
        } else {
            timeDisplay.style.color = '#FFE135';
        }
    }

// race-renderer.js - updateRankings() 함수 수정

        updateRankings(players) {
            const centerRankings = document.getElementById('centerRankings');
            if (centerRankings && centerRankings.style.opacity === '0') {
                centerRankings.style.opacity = '1';
            }
            const centerRankingList = document.getElementById('centerRankingList');
            if (!centerRankingList) return;

            if (this.rankingNodes.size !== players.length) {
                this.initRankingNodes(players);
            }

            const sortedPlayers = [...players].sort((a, b) => {
                if (a.finished && b.finished) return a.finishTime - b.finishTime;
                if (a.finished) return -1;
                if (b.finished) return 1;
                return b.progress - a.progress;
            });

            sortedPlayers.forEach((player, index) => {
                const node = this.rankingNodes.get(player);
                if (!node) return;

                // 순서가 달라진 경우에만 DOM 위치 이동 (파괴/재생성 0회)
                if (centerRankingList.children[index] !== node.item) {
                    centerRankingList.insertBefore(node.item, centerRankingList.children[index] || null);
                }

                const rankClass = index < 4 ? `rank-${index + 1}` : 'rank-5';
                node.num.className = `rank-number ${rankClass}`;
                node.num.textContent = index + 1;

                const pctNum = player.finished ? 100 : Math.min(100, Math.max(0, Math.round(player.progress * 100)));
                const pctText = player.finished ? '완주' : `${pctNum}%`;
                if (node.progress.textContent !== pctText) {
                    node.progress.textContent = pctText;
                }

                node.item.classList.toggle('player-boosted', !player.finished && player.boosted);
                node.item.classList.toggle('player-stunned', !player.finished && player.stunned);
                node.item.classList.toggle('player-swapping', !player.finished && player.swapping);
                node.item.classList.toggle('player-finished', player.finished);
            });
        }

    // 복수 당첨자 지원하는 결과 화면
    showModernResults(winners, selectionMode) {
        const overlay = document.getElementById('resultOverlay');
        const singleWinner = document.getElementById('singleWinner');
        const multipleWinners = document.getElementById('multipleWinners');
        const resultTitle = document.getElementById('resultTitle');
        
        // 첫 번째 페이지 설정 (당첨자)
        if (selectionMode === 'single' && winners.length === 1) {
            singleWinner.style.display = 'block';
            multipleWinners.style.display = 'none';
            
            const winner = winners[0];
            resultTitle.textContent = `${winner.rank} 당첨!`;
            
            const resultCharacter = document.getElementById('resultCharacter');
            this.loadResultCharacter(resultCharacter, winner.player);
            
            const resultName = document.getElementById('resultName');
            const resultSubtitle = document.getElementById('resultSubtitle');
            
            resultName.textContent = `${winner.player.name}님`;
            resultSubtitle.textContent = "커피 한 잔 부탁드려요!";
        } else {
            singleWinner.style.display = 'none';
            multipleWinners.style.display = 'block';
            
            resultTitle.textContent = `커피 당첨자!`;
            
            const winnersGrid = document.getElementById('winnersGrid');
            winnersGrid.innerHTML = '';
            
            winners.forEach(winner => {
                const winnerItem = document.createElement('div');
                winnerItem.className = 'winner-item';
                
                const winnerCharacter = document.createElement('div');
                winnerCharacter.className = 'winner-character';
                this.loadResultCharacter(winnerCharacter, winner.player);
                
                const winnerName = document.createElement('div');
                winnerName.className = 'winner-name';
                winnerName.textContent = winner.player.name;
                
                const winnerRank = document.createElement('div');
                winnerRank.className = 'winner-rank';
                winnerRank.textContent = `(${winner.rank})`;
                
                winnerItem.appendChild(winnerCharacter);
                winnerItem.appendChild(winnerName);
                winnerItem.appendChild(winnerRank);
                
                winnersGrid.appendChild(winnerItem);
            });
        }
        
        // 두 번째 페이지 설정 (전체 순위)
        this.setupFinalRankings(winners);
        
        // 카르셀 초기화
        this.initializeCarousel();
        
        overlay.style.display = 'flex';
        this.createCelebration();
    }

    //  최종 순위도 progress 기준으로 수정
    setupFinalRankings(winners) {
        const finalRankings = document.getElementById('finalRankings');
        finalRankings.innerHTML = '';
        
        // progress 기준으로 전체 플레이어 순위 계산
        const sortedPlayers = [...window.gameController.players].sort((a, b) => {
            if (a.finished && b.finished) {
                return a.finishTime - b.finishTime;
            }
            if (a.finished) return -1;
            if (b.finished) return 1;
            return b.progress - a.progress; //  progress 기준
        });
        
        const winnerPlayers = new Set(winners.map(w => w.player));
        
        sortedPlayers.forEach((player, index) => {
            const rankItem = document.createElement('div');
            rankItem.className = 'final-rank-item';
            
            const isWinner = winnerPlayers.has(player);
            if (isWinner) {
                rankItem.classList.add('winner');
            }
            
            const rankNumber = document.createElement('div');
            rankNumber.className = 'final-rank-number';
            rankNumber.textContent = index + 1;
            
            if (index === 0) rankNumber.classList.add('rank-1');
            else if (index === 1) rankNumber.classList.add('rank-2');
            else if (index === 2) rankNumber.classList.add('rank-3');
            else rankNumber.classList.add('other');
            
            const rankCharacter = document.createElement('div');
            rankCharacter.className = 'final-rank-character';
            this.loadResultCharacter(rankCharacter, player);
            
            const rankInfo = document.createElement('div');
            rankInfo.className = 'final-rank-info';
            
            const rankName = document.createElement('div');
            rankName.className = 'final-rank-name';
            rankName.textContent = player.name;
            
            const rankStatus = document.createElement('div');
            rankStatus.className = 'final-rank-status';
            // 🎯 progress 기준으로 상태 표시
            rankStatus.textContent = player.finished ? '완주' : `${Math.round(player.progress * 100)}% 진행`;
            
            rankInfo.appendChild(rankName);
            rankInfo.appendChild(rankStatus);
            
            rankItem.appendChild(rankNumber);
            rankItem.appendChild(rankCharacter);
            rankItem.appendChild(rankInfo);
            
            if (isWinner) {
                const winnerInfo = winners.find(w => w.player === player);
                const badge = document.createElement('div');
                badge.className = 'winner-badge';
                badge.textContent = '당첨';
                rankItem.appendChild(badge);
            }
            
            finalRankings.appendChild(rankItem);
        });
    }
    // 결승선은 .start-finish-gate로 깔끔하게 통합 표시 (개별 타일 중복 제거)
    createFinishLineTiles() {
        const existing = document.querySelectorAll('.finish-line-tile');
        existing.forEach(el => el.remove());
    }


    initializeCarousel() {
        let currentPage = 0;
        const pages = document.querySelectorAll('.result-page');
        const indicators = document.querySelectorAll('.indicator');
        const prevBtn = document.getElementById('prevBtn');
        const nextBtn = document.getElementById('nextBtn');
        
        const showPage = (pageIndex) => {
            pages.forEach((page, index) => {
                page.classList.remove('active', 'prev');
                if (index === pageIndex) {
                    page.classList.add('active');
                } else if (index < pageIndex) {
                    page.classList.add('prev');
                }
            });
            
            indicators.forEach((indicator, index) => {
                indicator.classList.toggle('active', index === pageIndex);
            });
            
            prevBtn.disabled = pageIndex === 0;
            nextBtn.disabled = pageIndex === pages.length - 1;
            
            currentPage = pageIndex;
        };
        
        prevBtn.onclick = () => {
            if (currentPage > 0) showPage(currentPage - 1);
        };
        
        nextBtn.onclick = () => {
            if (currentPage < pages.length - 1) showPage(currentPage + 1);
        };
        
        indicators.forEach((indicator, index) => {
            indicator.onclick = () => showPage(index);
        });
        
        showPage(0);
    }

    loadResultCharacter(container, player) {
        container.innerHTML = '';
        
        if (typeof lottie === 'undefined' || !player.lottieFile) {
            container.textContent = '🏃‍♂️';
            container.style.fontSize = container.classList.contains('winner-character') ? '25px' : '40px';
            return;
        }
        
        try {
            const resultAnimation = lottie.loadAnimation({
                container: container,
                renderer: 'svg',
                loop: true,
                autoplay: true,
                path: player.lottieFile
            });
            this.resultAnimations.push(resultAnimation);
            
            resultAnimation.addEventListener('config_ready', () => {
                resultAnimation.setSpeed(0.8);
            });
            
            resultAnimation.addEventListener('data_failed', () => {
                container.textContent = '🏃‍♂️';
                container.style.fontSize = container.classList.contains('winner-character') ? '25px' : '40px';
            });
        } catch (error) {
            console.error('Error loading result character:', error);
            container.textContent = '🏃‍♂️';
            container.style.fontSize = container.classList.contains('winner-character') ? '25px' : '40px';
        }
    }

    createCelebration() {
        for (let i = 0; i < 30; i++) {
            setTimeout(() => this.createConfetti(), i * 100);
        }
    }

    createConfetti() {
        const colors = ['#FFE135', '#FF6B78', '#43E97B', '#4DABF7', '#FF8A2B', '#A855F7'];
        const confetti = document.createElement('div');
        const size = 8 + Math.random() * 7;
        const color = colors[Math.floor(Math.random() * colors.length)];
        confetti.style.cssText = `
            position: fixed;
            left: ${Math.random() * 100}vw;
            top: -16px;
            width: ${size}px;
            height: ${size * 0.65}px;
            background: ${color};
            border: 1.5px solid #142557;
            border-radius: 3px;
            z-index: 10000;
            pointer-events: none;
        `;
        
        document.body.appendChild(confetti);
        
        confetti.animate([
            { transform: 'translateY(-16px) rotate(0deg)', opacity: 1 },
            { transform: `translateY(100vh) translateX(${(Math.random() - 0.5) * 200}px) rotate(${360 + Math.random() * 360}deg)`, opacity: 0 }
        ], {
            duration: 2400 + Math.random() * 1600,
            easing: 'ease-out'
        });
        
        setTimeout(() => confetti.remove(), 4200);
    }

    showCountdown(number) {
        const countdown = document.getElementById('countdown');
        countdown.textContent = number;
        countdown.classList.add('show');
        
        setTimeout(() => {
            countdown.classList.remove('show');
        }, 1000);
    }
}
