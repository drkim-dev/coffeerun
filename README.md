# 커피런 (CoffeeRun) 2.0

> **신개념 커피 내기 레이싱 게임** — 20초~60초 만에 끝나는 공정한 커피 당첨자 선정 레이싱!

[![Play Now](https://img.shields.io/badge/Play_Now-coffeerun.kr-1E7BFF?style=for-the-badge)](https://coffeerun.kr)
[![개발후기](https://img.shields.io/badge/개발후기-블로그_보기-142557?style=for-the-badge)](https://drkim-dev.tistory.com/1)

---

## 커피런 2.0 주요 업데이트

2025년 7월 첫 오픈 이후 많은 분들이 즐겨주신 커피런이 **2.0**으로 전면 리뉴얼되었습니다.
기존의 **6가지 랜덤 스킬과 공정한 레이스 로직은 그대로 유지**하면서 디자인, 편의 기능, 렌더링 성능을 대폭 개선했습니다.

- **전면 디자인 리뉴얼:** 생동감 있는 캐주얼 아케이드 톤 UI, 파스텔 스타디움 트랙, 코치 클립보드 실시간 기록표, 스타디움 전광판 스킬 알림 적용
- **캐릭터 직접 선택 픽창:** 다른 참가자와 중복되지 않게 원하는 캐릭터를 직접 선택 가능
- **결과 이미지 공유:** 당첨자·전체 순위·각 참가자 캐릭터·URL이 한 장에 담긴 고해상도 PNG 결과 카드 생성(이미지 복사 / 저장 / 모바일 공유)
- **방명록 탭 오픈:** 회사명 또는 닉네임으로 한 줄 응원과 당첨 후기를 남길 수 있는 방명록 추가
- **레이스 규칙 개선:**
  - 인원 변경 및 `다시하기` 시 입력해둔 참가자 이름 자동 유지
  - 단일 당첨 조건 확정 시 조기 종료 / 미완주 시 자동 연장전 도입
- **성능 최적화:** 60fps GPU 가속 이동(`translate3d`), 10Hz 리더보드 갱신, 모바일·태블릿·PC 반응형 최적화

---

## 게임 플레이

1. **설정하기:** 참가 인원(2~8명), 게임 시간(20초 / 40초 / 60초), 당첨 조건(꼴찌 / 뒤에서 2등 / 기타 복수 선택)을 고르고 이름을 입력합니다. 캐릭터를 클릭해 원하는 캐릭터로 변경할 수 있습니다.
2. **레이스 관전:** 출발과 동시에 자동 레이스가 진행되며, 40초·60초 모드에서는 랜덤 스킬이 발동해 마지막까지 결과를 예측할 수 없습니다.
3. **결과 확인 & 공유:** 최종 당첨자와 전체 순위를 확인하고, 한 장의 결과 이미지로 바로 복사·공유할 수 있습니다.

---

## 스킬 시스템 (6종)

| 스킬명 | 효과 |
|:---|:---|
| **대폭발** | 선두 2명의 속도가 대폭 감소하고 하위권이 가속합니다 |
| **번개 공격** | 상위권 절반이 일시 마비되고 나머지 참가자가 가속합니다 |
| **터보 부스터** | 하위권 2명이 폭발적으로 가속합니다 |
| **대혼란** | 모든 참가자의 순위가 부드럽게 뒤섞입니다 |
| **저격** | 1등과 꼴찌가 자리를 맞바꿉니다 |
| **각성** | 하위권 전체가 강력하게 가속합니다 |

---

## 기술 스택 & 구조

![HTML5](https://img.shields.io/badge/HTML5-E34F26?style=flat-square&logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?style=flat-square&logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?style=flat-square&logo=javascript&logoColor=black)
![Lottie](https://img.shields.io/badge/Lottie-00DDB3?style=flat-square&logo=lottie&logoColor=white)

```text
coffeerun/
├── index.html           # 메인 마크업, SEO 메타/JSON-LD, 모달
├── styles.css           # 커피런 2.0 스타일 및 반응형 레이아웃
├── config.js            # 게임 시간별 설정, 캐릭터 목록, API 설정
├── main.js              # 앱 진입점 및 모달/탭 전역 바인딩
├── game-controller.js   # 레이스 루프, 조기 종료/연장전, 결과 이미지 생성
├── player.js            # 참가자 물리 이동, 스킬 상태, 스왑 보간
├── race-renderer.js     # 스타디움 트랙, 코치 클립보드, 결과 화면 렌더링
├── event-system.js      # 6종 랜덤 스킬 발동 및 전광판 알림
├── guestbook.js         # 방명록 SWR 캐시, 페이지네이션, 등록 처리
└── animations/          # Lottie 캐릭터 & 로딩 애니메이션 JSON
```

---

## 라이선스 및 이용약관

- **허용:** 개인용 및 사내/회사 내부용 자유 이용, 학습 목적의 코드 열람
- **금지:** 상업적 목적의 이용, 무단 수정·재배포 및 복제

---

## 개발자 정보

**김준하 (drkim)**

- Website: https://coffeerun.kr
- Blog: https://drkim-dev.tistory.com/1
- Email: drkim1239@gmail.com
- Issues: [GitHub Issues](https://github.com/drkim-dev/coffeerun/issues)

---

*Copyright © 2025-2026. drkim*
