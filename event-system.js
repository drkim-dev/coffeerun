// event-system.js - 간소화된 이벤트 시스템 (복잡한 간격 조정 제거)

class EventSystem {
    constructor() {
        this.events = [
            {
                name: '💣 대폭발!',
                description: '선두 2명이 느려진다!',
                execute: (players) => this.bombEvent(players)
            },
            {
                name: '⚡ 번개 공격!',
                description: '상위권이 마비된다!',
                execute: (players) => this.lightningEvent(players)
            },
            {
                name: '🚀 터보 부스터!',
                description: '꼴찌가 빨라진다!',
                execute: (players) => this.boostEvent(players)
            },
            {
                name: '🌪️ 대혼란!',
                description: '모든 순위가 뒤바뀐다!',
                execute: (players) => this.chaosEvent(players)
            },
            {
                name: '🎯 저격!',
                description: '1등이 꼴찌가 된다!',
                execute: (players) => this.snipeEvent(players)
            },
            {
                name: '🔥 각성!',
                description: '하위권이 각성한다!',
                execute: (players) => this.spurtEvent(players)
            }
        ];
        this.usedEvents = [];
        this.notificationTimer = null;
    }

        //  대폭발 이벤트 (조건부 알림/파티클)
            bombEvent(players) {
                const sorted = players.sort((a, b) => b.progress - a.progress);
                const topPlayers = sorted.slice(0, Math.min(2, sorted.length));
                const bottomPlayers = sorted.slice(Math.min(2, sorted.length));
                
                const stunDur = CONFIG.SKILL_SYSTEM.SKILL_DURATIONS.STUN;
                const boostDur = Math.round(CONFIG.SKILL_SYSTEM.SKILL_DURATIONS.BOOST * 0.4);
                if (CONFIG.SHOW_EFFECTS) {
                    this.showEventNotification('대폭발', '선두 2명 감속', Math.max(stunDur, boostDur), 'nerf');
                }
                
                //  동적 스킬 지속시간 사용
                topPlayers.forEach(player => {
                    player.applyStun(stunDur);
                });

                //  동적 부스트 지속시간 사용
                bottomPlayers.forEach(player => {
                    player.applyBoost(boostDur);
                });

                console.log('💣 대폭발! 상위권 스턴, 나머지 부스터!');
            }

            // 번개공격 이벤트 (조건부 알림/파티클)
            lightningEvent(players) {
                const sorted = players.sort((a, b) => b.progress - a.progress);
                const targetCount = Math.min(3, Math.ceil(players.length / 2));
                const targets = sorted.slice(0, targetCount);
                const nonTargets = sorted.slice(targetCount);
                
                const stunDur = CONFIG.SKILL_SYSTEM.SKILL_DURATIONS.STUN;
                const boostDur = Math.round(CONFIG.SKILL_SYSTEM.SKILL_DURATIONS.BOOST * 0.5);
                if (CONFIG.SHOW_EFFECTS) {
                    this.showEventNotification('번개 공격', '상위권 일시 마비', Math.max(stunDur, boostDur), 'nerf');
                }
                
                //  동적 스킬 지속시간 사용
                targets.forEach(target => {
                    target.applyStun(stunDur);
                });

                //  동적 부스트 지속시간 사용
                nonTargets.forEach(player => {
                    player.applyBoost(boostDur);
                });

                console.log('⚡ 번개 공격! 상위권 마비, 나머지 각성!');
            }

            // 터보부스터 이벤트 (조건부 알림/파티클)
            boostEvent(players) {
                const sorted = players.sort((a, b) => a.progress - b.progress);
                const bottomPlayers = sorted.slice(0, Math.min(2, sorted.length));
                
                const boostDur = CONFIG.SKILL_SYSTEM.SKILL_DURATIONS.BOOST;
                if (CONFIG.SHOW_EFFECTS) {
                    this.showEventNotification('터보 부스터', '하위권 급가속', boostDur, 'buff');
                }
                
                //  동적 부스트 지속시간 사용
                bottomPlayers.forEach(player => {
                    player.applyBoost(boostDur);
                });

                console.log('🚀 터보 부스터! 하위권이 부스트되었습니다!');
            }

            // 각성 이벤트 (조건부 알림/파티클)
            spurtEvent(players) {
                const sorted = players.sort((a, b) => a.progress - b.progress);
                const bottomHalf = sorted.slice(0, Math.ceil(sorted.length / 2));
                
                const boostDur = CONFIG.SKILL_SYSTEM.SKILL_DURATIONS.BOOST;
                if (CONFIG.SHOW_EFFECTS) {
                    this.showEventNotification('각성', '하위권 전체 가속', boostDur, 'buff');
                }
                
                //  동적 부스트 지속시간 사용
                bottomHalf.forEach(player => {
                    player.applyBoost(boostDur);
                });

                console.log('🔥 각성! 하위권이 각성했습니다!');
            }

            // 🌪️ 대혼란 이벤트 (조건부 알림/파티클)
            chaosEvent(players) {
                const activePlayers = players.filter(p => !p.finished);
                if (activePlayers.length < 2) return;
                
                if (CONFIG.SHOW_EFFECTS) {
                    this.showEventNotification('대혼란', '전체 순위 셔플', CONFIG.SKILL_SYSTEM.NOTIFICATION_DURATIONS.INSTANT, 'chaos');
                }
                
                // progress 기준으로 섞기
                const progressValues = activePlayers.map(p => p.progress);
                const shuffledProgress = [...progressValues];
                
                // Fisher-Yates 셔플
                for (let i = shuffledProgress.length - 1; i > 0; i--) {
                    const j = Math.floor(Math.random() * (i + 1));
                    [shuffledProgress[i], shuffledProgress[j]] = [shuffledProgress[j], shuffledProgress[i]];
                }
                
                // progress 부드럽게 슬라이드 교환 (0.8초)
                activePlayers.forEach((player, index) => {
                    player.startSwapTo(shuffledProgress[index], 800);
                });
                
                console.log('🌪️ 대혼란! 모든 순위가 뒤바뀌었습니다!');
            }

            // 🎯 저격 이벤트 (조건부 알림/파티클)
            snipeEvent(players) {
                if (players.length < 2) return;
                
                if (CONFIG.SHOW_EFFECTS) {
                    this.showEventNotification('저격', '1등과 꼴찌 자리 교체', CONFIG.SKILL_SYSTEM.NOTIFICATION_DURATIONS.INSTANT, 'chaos');
                }
                
                const sorted = players.sort((a, b) => b.progress - a.progress);
                const first = sorted[0];
                const last = sorted[sorted.length - 1];
                
                // 1등과 꼴찌가 트랙 위에서 서로 스쳐 지나가며 0.85초 동안 부드럽게 자리 교환
                const firstProgress = first.progress;
                const lastProgress = last.progress;
                first.startSwapTo(lastProgress, 850);
                last.startSwapTo(firstProgress, 850);
                
                console.log('🎯 저격! 1등과 꼴찌가 자리를 바꿨습니다!');
            }

            // 스타디움 전광판 스킬 알림 (화면 중앙 상단 오버레이, 캐릭터 스킬 지속시간과 정확히 동기화)
            showEventNotification(title, description, duration = null, type = 'nerf') {
                const notificationDuration = duration || 1800;
                const notification = document.getElementById('eventNotification') || document.getElementById('trackEventNotification');
                if (!notification) return;
                
                notification.className = `event-notification event-${type}`;
                notification.innerHTML = `
                    <span class="event-dot"></span>
                    <span class="event-title">${title}</span>
                    <span class="event-sep">·</span>
                    <span class="event-desc">${description}</span>
                `;
                notification.style.display = 'inline-flex';
                
                if (this.notificationTimer) clearTimeout(this.notificationTimer);
                this.notificationTimer = setTimeout(() => {
                    notification.style.display = 'none';
                    this.notificationTimer = null;
                }, notificationDuration);
            }

    // 랜덤 이벤트 실행
    triggerRandomEvent(players) {
        const activePlayers = players.filter(p => !p.finished);
        if (activePlayers.length < 2) return;
        
        const availableEvents = this.events.filter((_, index) => 
            !this.usedEvents.includes(index)
        );
        
        if (availableEvents.length === 0) {
            this.usedEvents = [];
            return this.triggerRandomEvent(players);
        }
        
        const event = availableEvents[Math.floor(Math.random() * availableEvents.length)];
        const eventIndex = this.events.indexOf(event);
        this.usedEvents.push(eventIndex);
        
        event.execute(activePlayers);
    }

    // 이벤트 시스템 리셋
    reset() {
        this.usedEvents = [];
        if (this.notificationTimer) {
            clearTimeout(this.notificationTimer);
            this.notificationTimer = null;
        }
        const trackNoti = document.getElementById('trackEventNotification');
        if (trackNoti) trackNoti.style.display = 'none';
        const notification = document.getElementById('eventNotification');
        if (notification) notification.style.display = 'none';
    }

    //  파티클 효과 함수 (저격, 대혼란용)
    addParticleEffect(element, emoji, color) {
        if (!element) return;
        
        const player = this.getPlayerFromElement(element);
        let direction = 'top';
        
        if (player && player.getPosition) {
            const trackPath = this.getTrackPath();
            if (trackPath) {
                const pos = player.getPosition(trackPath);
                if (pos.angle === 90) direction = 'right';
                else if (pos.angle === 180) direction = 'bottom';
                else if (pos.angle === 270) direction = 'left';
            }
        }
        
        const particle = document.createElement('div');
        particle.textContent = emoji;
        particle.style.cssText = `
            position: absolute;
            font-size: 20px;
            pointer-events: none;
            z-index: 1000;
            text-shadow: 0 0 10px ${color};
        `;
        
        const rect = element.getBoundingClientRect();
        particle.style.left = rect.left + 'px';
        particle.style.top = rect.top + 'px';
        
        if (!document.getElementById('particle-styles')) {
            const style = document.createElement('style');
            style.id = 'particle-styles';
            style.textContent = `
                @keyframes particle-float-top {
                    0% { transform: translateY(0) scale(1) rotate(0deg); opacity: 1; }
                    50% { transform: translateY(-30px) scale(1.5) rotate(180deg); opacity: 1; }
                    100% { transform: translateY(-60px) scale(2) rotate(360deg); opacity: 0; }
                }
                @keyframes particle-float-right {
                    0% { transform: rotate(90deg) translateY(0) scale(1); opacity: 1; }
                    50% { transform: rotate(90deg) translateY(-30px) scale(1.5); opacity: 1; }
                    100% { transform: rotate(90deg) translateY(-60px) scale(2); opacity: 0; }
                }
                @keyframes particle-float-bottom {
                    0% { transform: scaleX(-1) translateY(0) scale(1); opacity: 1; }
                    50% { transform: scaleX(-1) translateY(-30px) scale(1.5); opacity: 1; }
                    100% { transform: scaleX(-1) translateY(-60px) scale(2); opacity: 0; }
                }
                @keyframes particle-float-left {
                    0% { transform: rotate(-90deg) translateY(0) scale(1); opacity: 1; }
                    50% { transform: rotate(-90deg) translateY(-30px) scale(1.5); opacity: 1; }
                    100% { transform: rotate(-90deg) translateY(-60px) scale(2); opacity: 0; }
                }
            `;
            document.head.appendChild(style);
        }
        
        particle.style.animation = `particle-float-${direction} 1.5s ease-out forwards`;
        
        document.body.appendChild(particle);
        setTimeout(() => particle.remove(), 1500);
    }
    
    getPlayerFromElement(element) {
        if (window.gameController && window.gameController.players) {
            return window.gameController.players.find(p => p.element === element);
        }
        return null;
    }
    
    getTrackPath() {
        if (window.gameController && window.gameController.renderer) {
            return window.gameController.renderer.trackPath;
        }
        return null;
    }
}