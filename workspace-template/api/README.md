# ev-api

가상 전기차 충전 서비스 API (실습용, Node 22.18 이상)

- `npm run seed` — 샘플 DB(`data/charge.db`)와 결제 로그(`logs/payment.log`)를 새로 만든다
- `npm start` — http://localhost:4000
- `npm test` — 단위 테스트
- `npm run db -- "SELECT ..."` — 샘플 DB에 SQL을 실행해 표로 본다. `sqlite3` 명령이 없는 환경(Windows)에서도 된다
