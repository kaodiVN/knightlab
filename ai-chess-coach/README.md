# KnightLab — AI Chess Coach

Ứng dụng web cờ vua tiếng Việt, ưu tiên desktop, chạy tại máy người dùng. Bản hiện tại là MVP có thể mở rộng: chơi với AI, luật cờ đầy đủ qua `chess.js`, engine tìm kiếm nội bộ trong Web Worker, nhận xét sau từng nước, lưu PGN/ván đấu và bài luyện tập cá nhân.

## 1. Yêu cầu

- Node.js 20 trở lên (khuyến nghị Node.js 22).
- npm.
- Trình duyệt hiện đại có hỗ trợ Web Worker và IndexedDB.

## 2. Cài đặt và chạy

Mở terminal tại thư mục dự án:

```bash
npm install
npm run dev
```

Vite sẽ in địa chỉ local (thường là `http://localhost:5173`). Mở địa chỉ đó trong trình duyệt.

Tạo bản production:

```bash
npm run build
npm run preview
```

## 3. Những gì đang hoạt động

### Play & Coach

- Bàn cờ 8×8; click để chọn/đi quân và kéo thả trên desktop.
- Luật đi quân, nước đi hợp lệ, nhập thành, bắt tốt qua đường, phong cấp (chọn Hậu/Xe/Tượng/Mã), chiếu, chiếu hết và hòa do `chess.js` xử lý.
- Chơi Trắng hoặc Đen; sáu mức độ tìm kiếm từ Beginner đến Master.
- Hoàn tác một lượt, lật bàn, gợi ý, xem lịch sử SAN, thanh đánh giá, xuất PGN.
- Sau mỗi nước của người chơi và AI, engine phân tích vị trí trước/sau, so sánh với nước engine ưu tiên và phân loại Best/Excellent/Good/Inaccuracy/Mistake/Blunder.
- Có thể nhấn vào nước đi trong Move History để xem lại vị trí và nhận xét của nước đó.
- Khi ván kết thúc, tạo báo cáo sau trận với nước đi tốt, sai lầm, các bước ngoặt và bài học cần xem lại dựa trên kết quả phân tích.

### Training, History, Statistics

- Tự lưu ván đấu trong IndexedDB; trình duyệt không hỗ trợ IndexedDB sẽ dùng localStorage dự phòng.
- Lưu PGN, FEN, SAN, phân tích và nhãn nước đi.
- Nhập/xuất PGN.
- Sau ván đấu, tạo bài tập từ các nước Mistake/Blunder đã có best move được engine tìm thấy.
- Trang Statistics tổng hợp kết quả ván và phân loại nước đi. Chỉ số trung bình centipawn loss được ghi rõ là ước tính; không tự tạo Elo hoặc Accuracy.

### Engine

Mặc định dùng engine tìm kiếm nội bộ, chạy trong `src/chess/engine.worker.js` và dùng `negamax + alpha-beta` cùng đánh giá vật chất/vị trí. Nó là engine thực sự có tìm kiếm nước đi, nhưng có giới hạn về độ sâu và sức mạnh; không tương đương Stockfish và không có Elo được hiệu chuẩn.

Engine chơi và engine huấn luyện sử dụng cấu hình độ sâu khác nhau: độ sâu AI thay đổi theo cấp độ chơi, còn phân tích nước đi dùng mức tìm kiếm riêng. Như vậy việc chọn AI Beginner không làm giảm độ sâu phân tích của Coach.

## 4. Bật Stockfish WebAssembly (tùy chọn)

Bản Stockfish không được đóng gói sẵn trong repository. Để tích hợp:

1. Lấy một bản phân phối Stockfish.js WebAssembly single-thread tương thích UCI.
2. Đặt entry worker tại `public/engine/stockfish.js`.
3. Đặt các file `.wasm` và file runtime đi kèm đúng đường dẫn tương đối mà bản phân phối yêu cầu. Không đổi tên file nếu build tham chiếu tên cố định.
4. Chạy lại `npm run dev`, vào **Settings → Engine source**, chọn **Stockfish WebAssembly**.

Ứng dụng giao tiếp qua UCI (`uci`, `isready`, `position fen`, `go depth`). Nếu worker hoặc WASM không tải được, ứng dụng tự quay về engine nội bộ và thông báo trên giao diện.

**Lưu ý giấy phép:** Stockfish được phân phối theo GPL. Khi đưa binary/worker Stockfish vào một sản phẩm phát hành, hãy tuân thủ giấy phép và nghĩa vụ phân phối mã nguồn tương ứng của bản Stockfish được sử dụng.

## 5. Cấu trúc mã nguồn

```text
ai-chess-coach/
├── index.html
├── package.json
├── README.md
├── public/
│   └── engine/                 # nơi đặt Stockfish.js/WASM nếu bật
└── src/
    ├── main.js                 # giao diện, điều khiển ván và các trang
    ├── style.css               # thiết kế responsive
    ├── storage.js              # IndexedDB + localStorage fallback
    └── chess/
        ├── coach.js            # phân loại và giải thích nước đi
        ├── engine.js           # adapter engine nội bộ / UCI Stockfish
        └── engine.worker.js    # tìm kiếm cờ trong Web Worker
```

## 6. Giới hạn hiện tại và hướng phát triển

- Engine nội bộ là bản tìm kiếm nền tảng, chưa có opening book, tablebase, quiescence search, hiệu chuẩn Elo hoặc bộ kiểm định sức mạnh. Các mức Beginner–Master là cấu hình tìm kiếm, không phải mức Elo.
- Brilliant và Book không tự động gán: bản này không có opening database và chưa có bộ xác minh hy sinh chiến thuật đủ tin cậy.
- Lời giải thích Coach hiện được tạo theo dữ liệu engine và thông tin nước đi; chưa kết nối LLM. Nội dung không tự phỏng đoán kế hoạch dài hạn hoặc các đòn chiến thuật không được engine hỗ trợ.
- Bài tập cá nhân hiện tập trung vào vị trí Mistake/Blunder có nước engine đề xuất. Chưa có thư viện bài tập được biên tập theo chủ đề.
- Dữ liệu lưu tại trình duyệt hiện tại; chưa có đăng nhập, backend hoặc đồng bộ đa thiết bị.
- Import PGN hiện tái dựng đầy đủ các vị trí và cho phép phân tích hàng loạt bằng nút Analyze. Ván nhập không tự được gán nhãn cho các nước trước khi chạy phân tích.

Các module đã được chia để có thể bổ sung backend, tài khoản, engine Stockfish chuyên dụng, opening book, LLM explanation, puzzle validator và kiểm thử tự động ở các giai đoạn tiếp theo.

## 7. Lưu ý riêng tư

Ván cờ và thiết lập được lưu cục bộ trong trình duyệt trên thiết bị đang dùng. Bản cơ sở không yêu cầu API key, không gửi PGN lên máy chủ ứng dụng. Google Fonts trong CSS là tùy chọn giao diện; khi ngoại tuyến, trình duyệt sử dụng font dự phòng.
