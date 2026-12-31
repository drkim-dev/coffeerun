// player.js - 최적화된 플레이어 (GPU translate3d, 타이머 안전 관리, 닉네임 완전 동기화)

class Player {
    constructor(name, lottieFile, index) {
        this.name = name;
        this.lottieFile = lottieFile;
        this.index = index;

        // 기본 진행률과 속도
        this.progress = this.getInitialPosition(index);
        this.baseSpeed = this.generateUniqueSpeed();

        // DOM 요소들
        this.element = null;
        this.nameElement = null;
        this.lottieAnimation = null;

        // 상태
        this.stunned = false;
        this.boosted = false;
        this.reversed = false;
        this.finished = false;
        this.finishTime = 0;

        // 타이머 ID 관리 (중복 스킬 발동 시 타이머 꼬임 방지)
        this.stunTimer = null;
        this.boostTimer = null;
        this.reverseTimer = null;

        // 위치 교환(저격/대혼란) 부드러운 이동 상태
        this.swapState = null;

        // 마지막 시각 상태 캐시 (매 프레임 불필요한 DOM/Lottie 호출 방지)
        this._lastAnimState = null;

        // 속도 변동 시스템
        this.personalMultiplier = 0.8 + Math.random() * 0.4;
        this.randomSpeedMultiplier = 1.0;
        this.lastRandomSpeedUpdate = 0;
        this.consistencyFactor = Math.random();

        // 추월 상태 관리
        this.isOvertaking = false;
        this.overtakeStartTime = 0;
        this.overtakeTarget = 0;
    }

    get swapping() {
        return this.swapState !== null;
    }

    // 스킬 발동 중에는 항상 추월/겹침 허용 (타이머 꼬임 원천 차단)
    get allowOverlap() {
        return this.stunned || this.boosted || this.reversed || this.swapping;
    }

    // 저격/대혼란 시 순간이동 대신 부드럽게 슬라이드 이동
    startSwapTo(targetProgress, duration = 750) {
        if (this.finished) return;
        this.isOvertaking = false;
        this.swapState = {
            startProgress: this.progress,
            targetProgress: Math.max(0, Math.min(0.99, targetProgress)),
            startTime: Date.now(),
            duration: duration
        };
    }

    getInitialPosition(index) {
        const baseOffset = index * 0.02;
        const randomOffset = (Math.random() - 0.5) * 0.01;
        return Math.max(0, -(baseOffset + randomOffset));
    }

    generateUniqueSpeed() {
        const min = CONFIG.SPEED.BASE_MIN;
        const max = CONFIG.SPEED.BASE_MAX;
        const range = max - min;

        const personalRange = range * (0.7 + Math.random() * 0.6);
        const personalMin = min + (Math.random() * (range - personalRange));

        return personalMin + Math.random() * personalRange;
    }

    updatePosition(deltaTime, allPlayers = [], trackPath, currentTime = Date.now()) {
        if (this.finished) return;

        // 저격/대혼란 위치 교환 애니메이션 중이면 부드럽게 보간 이동
        if (this.swapState) {
            const t = Math.min(1, (currentTime - this.swapState.startTime) / this.swapState.duration);
            // Ease-in-out cubic
            const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
            this.progress = this.swapState.startProgress + (this.swapState.targetProgress - this.swapState.startProgress) * eased;
            if (t >= 1) {
                this.progress = this.swapState.targetProgress;
                this.swapState = null;
            }
            return;
        }

        if (this.stunned) return;

        // 주기적으로 랜덤 속도 업데이트
        if (currentTime - this.lastRandomSpeedUpdate >= CONFIG.SPEED.RANDOM_INTERVAL) {
            this.updateRandomSpeed(allPlayers);
            this.lastRandomSpeedUpdate = currentTime;
        }

        let speed = this.baseSpeed;

        // 간단한 캐치업 시스템
        if (allPlayers.length > 0) {
            const ranking = this.getRanking(allPlayers);
            const totalPlayers = allPlayers.filter(p => !p.finished).length;

            if (ranking === totalPlayers) {
                const leadDistance = this.getDistanceToLeader(allPlayers);
                if (leadDistance > CONFIG.CATCHUP_SYSTEM.MIN_DISTANCE_FOR_CATCHUP) {
                    speed *= CONFIG.CATCHUP_SYSTEM.LAST_PLACE_BOOST;
                }
            } else if (ranking === 1) {
                const lastDistance = this.getDistanceToLast(allPlayers);
                if (lastDistance > CONFIG.CATCHUP_SYSTEM.MIN_DISTANCE_FOR_CATCHUP) {
                    speed *= CONFIG.CATCHUP_SYSTEM.LEADER_PENALTY;
                }
            }
        }

        // 상태별 효과
        if (this.boosted) speed *= 2.8;
        if (this.reversed) speed *= -1.2;

        // 추월 중이면 속도 2배
        if (this.isOvertaking) {
            speed *= 2.0;
            if (this.progress > this.overtakeTarget) {
                this.isOvertaking = false;
            }
        }

        speed *= this.randomSpeedMultiplier;

        this.progress += speed * (deltaTime / 1000);
        this.progress = Math.max(0, this.progress);

        // 완주 체크
        if (this.progress >= 1 && !this.finished) {
            this.finished = true;
            this.finishTime = currentTime;
            this.clearStatusTimers();
            this.fadeOut();
        }
    }

    getDistanceToLeader(allPlayers) {
        let maxProgress = -Infinity;
        for (let i = 0; i < allPlayers.length; i++) {
            const p = allPlayers[i];
            if (!p.finished && p.progress > maxProgress) {
                maxProgress = p.progress;
            }
        }
        return maxProgress === -Infinity ? 0 : Math.abs(maxProgress - this.progress);
    }

    getDistanceToLast(allPlayers) {
        let minProgress = Infinity;
        for (let i = 0; i < allPlayers.length; i++) {
            const p = allPlayers[i];
            if (!p.finished && p.progress < minProgress) {
                minProgress = p.progress;
            }
        }
        return minProgress === Infinity ? 0 : Math.abs(this.progress - minProgress);
    }

    applyStun(duration = null) {
        const stunDuration = duration || CONFIG.SKILL_SYSTEM.SKILL_DURATIONS.STUN;
        if (this.stunTimer) clearTimeout(this.stunTimer);

        this.stunned = true;
        this.isOvertaking = false;

        this.stunTimer = setTimeout(() => {
            this.stunned = false;
            this.stunTimer = null;
        }, stunDuration);
    }

    applyBoost(duration = null) {
        const boostDuration = duration || CONFIG.SKILL_SYSTEM.SKILL_DURATIONS.BOOST;
        if (this.boostTimer) clearTimeout(this.boostTimer);

        this.boosted = true;

        this.boostTimer = setTimeout(() => {
            this.boosted = false;
            this.boostTimer = null;
        }, boostDuration);
    }

    applyReverse(duration = 4000) {
        if (this.reverseTimer) clearTimeout(this.reverseTimer);

        this.reversed = true;

        this.reverseTimer = setTimeout(() => {
            this.reversed = false;
            this.reverseTimer = null;
        }, duration);
    }

    clearStatusTimers() {
        if (this.stunTimer) { clearTimeout(this.stunTimer); this.stunTimer = null; }
        if (this.boostTimer) { clearTimeout(this.boostTimer); this.boostTimer = null; }
        if (this.reverseTimer) { clearTimeout(this.reverseTimer); this.reverseTimer = null; }
        this.stunned = false;
        this.boosted = false;
        this.reversed = false;
        this.swapState = null;
    }

    updateRandomSpeed(allPlayers = []) {
        const ranking = this.getRanking(allPlayers);
        const totalPlayers = allPlayers.filter(p => !p.finished).length;

        const stabilityFactor = this.consistencyFactor > 0.7 ? 1.2 : 0.8;
        const baseRandom = 0.8 + Math.random() * 0.4;
        this.randomSpeedMultiplier = baseRandom * this.personalMultiplier * stabilityFactor;

        this.baseSpeed = this.generateUniqueSpeed();

        if (ranking === totalPlayers) {
            this.randomSpeedMultiplier *= 1.1;
        } else if (ranking === 1) {
            this.randomSpeedMultiplier *= 0.95;
        }
    }

    getRanking(allPlayers) {
        let rank = 1;
        for (let i = 0; i < allPlayers.length; i++) {
            const p = allPlayers[i];
            if (!p.finished && p !== this && p.progress > this.progress) {
                rank++;
            }
        }
        return rank;
    }

    getPosition(trackPath) {
        const normalizedProgress = this.progress % 1;
        let x, y, angle = 0;

        if (normalizedProgress < trackPath.topRatio) {
            const segmentProgress = normalizedProgress / trackPath.topRatio;
            x = trackPath.margin + (segmentProgress * trackPath.width);
            y = trackPath.margin;
            angle = 0;
        } else if (normalizedProgress < trackPath.topRatio + trackPath.rightRatio) {
            const segmentProgress = (normalizedProgress - trackPath.topRatio) / trackPath.rightRatio;
            x = trackPath.margin + trackPath.width;
            y = trackPath.margin + (segmentProgress * trackPath.height);
            angle = 90;
        } else if (normalizedProgress < trackPath.topRatio + trackPath.rightRatio + trackPath.bottomRatio) {
            const segmentProgress = (normalizedProgress - trackPath.topRatio - trackPath.rightRatio) / trackPath.bottomRatio;
            x = trackPath.margin + trackPath.width - (segmentProgress * trackPath.width);
            y = trackPath.margin + trackPath.height;
            angle = 180;
        } else {
            const segmentProgress = (normalizedProgress - trackPath.topRatio - trackPath.rightRatio - trackPath.bottomRatio) / trackPath.leftRatio;
            x = trackPath.margin;
            y = trackPath.margin + trackPath.height - (segmentProgress * trackPath.height);
            angle = 270;
        }

        return { x, y, angle };
    }

    // GPU translate3d 기반 렌더링 + 캐릭터와 닉네임 100% 좌표 동기화
    updateVisual(trackPath) {
        if (!this.element || !trackPath || this.finished) return;

        const pos = this.getPosition(trackPath);
        const vehicleSize = trackPath.vehicleSize;
        const offsetY = vehicleSize * 0.16;
        const offsetX = vehicleSize * 0.06;

        let left = pos.x - vehicleSize / 2;
        let top = pos.y - vehicleSize / 2;

        if (pos.angle === 0 || pos.angle === 180) {
            top -= offsetY;
        } else if (pos.angle === 90) {
            left += offsetX;
        } else if (pos.angle === 270) {
            left -= offsetX;
        }

        let orientTransform = 'scaleX(1)';
        if (pos.angle === 90) orientTransform = 'rotate(90deg)';
        else if (pos.angle === 180) orientTransform = 'scaleX(-1)';
        else if (pos.angle === 270) orientTransform = 'rotate(-90deg)';

        const scaleTransform = this.boosted ? ' scale(1.18)' : '';
        this.element.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0) ${orientTransform}${scaleTransform}`;

        // 닉네임도 동일한 left/top 기준으로 캐릭터 바로 아래 중앙에 고정
        if (this.nameElement) {
            const nameX = left + vehicleSize / 2;
            const nameY = top + vehicleSize + 2;
            this.nameElement.style.transform = `translate3d(${nameX.toFixed(1)}px, ${nameY.toFixed(1)}px, 0) translateX(-50%)`;
        }

        // 상태가 실제로 바뀔 때만 Lottie 속도 및 CSS 클래스 갱신 (매 프레임 중복 호출 제거)
        const stateKey = `${this.stunned ? 1 : 0}${this.boosted ? 1 : 0}${this.reversed ? 1 : 0}${this.swapping ? 1 : 0}`;
        if (this._lastAnimState !== stateKey) {
            this._lastAnimState = stateKey;

            if (this.lottieAnimation) {
                if (this.stunned && !this.swapping) {
                    this.lottieAnimation.pause();
                } else if (this.swapping) {
                    this.lottieAnimation.setDirection(1);
                    this.lottieAnimation.setSpeed(2.6);
                    this.lottieAnimation.play();
                } else if (this.boosted) {
                    this.lottieAnimation.setDirection(1);
                    this.lottieAnimation.setSpeed(3.0);
                    this.lottieAnimation.play();
                } else if (this.reversed) {
                    this.lottieAnimation.setDirection(-1);
                    this.lottieAnimation.setSpeed(2.0);
                    this.lottieAnimation.play();
                } else {
                    this.lottieAnimation.setDirection(1);
                    this.lottieAnimation.setSpeed(1.5);
                    this.lottieAnimation.play();
                }
            }

            this.element.classList.toggle('stunned', this.stunned);
            this.element.classList.toggle('boosted', this.boosted);
            this.element.classList.toggle('reversed', this.reversed);
            this.element.classList.toggle('swapping', this.swapping);

            if (this.nameElement) {
                this.nameElement.classList.toggle('stunned', this.stunned);
                this.nameElement.classList.toggle('boosted', this.boosted);
                this.nameElement.classList.toggle('swapping', this.swapping);
            }
        }
    }

    fadeOut() {
        if (this.element) {
            this.element.style.display = 'none';
        }
        if (this.nameElement) {
            this.nameElement.style.display = 'none';
        }
        if (this.lottieAnimation) {
            this.lottieAnimation.pause();
        }
    }
}
