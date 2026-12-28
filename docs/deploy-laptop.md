# Tự động deploy Jbam và game lên laptop

Laptop tự hỏi GitHub mỗi 2 phút. Nhánh phát hành nào có commit mới và test đạt thì laptop build và chạy bản đó. GitHub không cần kết nối tới laptop và không giữ khóa nào.

| Repo | Nhánh phát hành | Phục vụ |
|---|---|---|
| BAM_backend | `main` | `/api`, database, hàng đợi |
| BAM_frontend | `main` | trang web; chuyển `/api` và `/badminton/` vào trong |
| jerry-badminton-game | `adopt-badminton` | `/badminton/` và server đấu online |

Ba repo vẫn tách riêng. Mỗi repo là một project Docker Compose, nối với nhau qua mạng Docker `jb_net`.

## Cài lần đầu

Làm trên laptop, bằng user vẫn dùng để chạy Docker (không dùng `sudo` trừ chỗ có ghi).

### 1. Đưa website sống lại

```bash
docker start cloudflared
docker update --restart unless-stopped cloudflared   # tự chạy khi bật máy
sudo systemctl enable docker
```

`cloudflared` trên laptop chạy bằng Docker, nên `systemctl` báo nó `inactive` là bình thường. Website báo lỗi 1033 là do tunnel mất kết nối. Báo lỗi 502 thì tunnel vẫn chạy, còn container web phía sau đang hỏng.

Để laptop không ngủ khi gập máy:

```bash
sudo systemctl mask sleep.target suspend.target hibernate.target hybrid-sleep.target
```

### 2. Cài script

Script nằm trong repo game. Trước khi nhánh này được gộp vào `adopt-badminton`, thêm `-b feature/play-online` vào lệnh clone.

```bash
git clone https://github.com/sptjerry19/jerry-badminton-game.git ~/jbam-setup
bash ~/jbam-setup/tools/deploy/install.sh
```

Lệnh này tạo `~/jbam-deploy` với bản clone riêng của ba repo. Thư mục code và container đang chạy không bị đụng tới.

### 3. Chép cấu hình

```bash
cp ~/server/BAM_backend/.env ~/jbam-deploy/env/backend.env
cp ~/server/.env             ~/jbam-deploy/env/frontend.env
nano ~/jbam-deploy/env/game.env
chmod 600 ~/jbam-deploy/env/*.env
```

`frontend.env` phải có bốn dòng `VITE_REVERB_...`; lệnh `doctor` ở bước 4 sẽ báo nếu thiếu.

`game.env` gồm:

```ini
# Bốn dòng này chép y nguyên từ frontend.env
VITE_REVERB_APP_KEY=
VITE_REVERB_HOST=
VITE_REVERB_PORT=
VITE_REVERB_SCHEME=
# Một chuỗi bí mật; dán cùng giá trị vào backend.env. Tạo bằng: openssl rand -hex 32
BADMINTON_SERVER_KEY=
# Id tài khoản Jbam của người quản trị game, cách nhau bằng dấu phẩy
OPERATOR_IDS=
```

### 4. Kiểm tra

```bash
python3 ~/jbam-deploy/jbam_deploy.py doctor
```

Lệnh này chỉ xem, không thay đổi gì và không in mật khẩu. Sửa hết các dòng `LỖI` trước khi đi tiếp.

Cấu hình mẫu viết theo laptop hiện tại:

- Backend là project `bam_backend`, dùng `docker-compose.yml` và `docker-compose.social.yml`. Database cũ được dùng tiếp. Content Studio chưa được bật.
- Tunnel trỏ tới `http://landing:80` trong mạng `server_server`. Container web mới nhận luôn tên `landing` ở đó (`frontend.server.yml`), nên không phải sửa gì trên Cloudflare.

### 5. Đưa code lên nhánh phát hành

Gộp theo thứ tự backend, web, game. Script cũng đợi backend chạy xong mới chạy hai phần kia lần đầu.

1. BAM_backend: `feature/badminton-all` vào `main` (có 10 file thay đổi database)
2. BAM_frontend: `feature/content-studio-foundation` vào `main`
3. jerry-badminton-game: `feature/play-online` vào `adopt-badminton`

### 6. Deploy lần đầu và bật tự động

Chạy tay lần đầu để xem được từng bước:

```bash
python3 ~/jbam-deploy/jbam_deploy.py tick
```

Nếu ghi "chờ GitHub bắt đầu test" hoặc "đang chờ test" thì vài phút sau chạy lại. Lệnh `status` phải cho thấy cả ba repo đang chạy.

Lúc này container web cũ và mới cùng trả lời khách. Tắt container cũ:

```bash
docker stop landing
```

Mở website kiểm tra. Nếu có lỗi thì quay lại web cũ bằng `docker start landing && docker stop bam_frontend-web-1`.

Từ đây đừng dùng `~/server/deploy.sh` nữa, vì nó dựng lại container web cũ. Khi mọi thứ ổn thì bật tự động:

```bash
sudo cp ~/jbam-deploy/jbam-deploy.{service,timer} /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now jbam-deploy.timer
```

## Bật bot cho tìm trận online

Khi bật, người tìm trận quá 8–20 giây mà không có ai sẽ được ghép với tài khoản bot. Mặc định là tắt.

1. Backend phải chạy bản có lệnh `badminton:bots`. Tạo tài khoản và lấy danh sách:

   ```bash
   docker exec bam_backend-backend-1 php artisan badminton:bots > ~/bots.json
   ```

   Tên container xem bằng `docker ps`. Chạy lại lệnh này không tạo trùng.

2. Chép danh sách vào data của máy chủ trận:

   ```bash
   docker cp ~/bots.json "$(docker ps -qf name=badminton-match)":/data/bots.json
   ```

3. Thêm vào `~/jbam-deploy/env/game.env` rồi chạy `redeploy game`:

   ```ini
   ONLINE_BOTS=on
   BOT_ACCOUNTS_FILE=/data/bots.json
   ```

Muốn tắt thì đặt `ONLINE_BOTS=off` và giữ nguyên dòng `BOT_ACCOUNTS_FILE`. Bỏ dòng đó thì các trận cũ với bot bị tính lại như gặp người thật. Tệp thiếu hoặc sai thì máy chủ trận không khởi động và ghi lý do trong log.

Trang "Vận hành" trong game có số trận ghép được và số trận có bot trong đó.

## Dùng hằng ngày

Muốn phát hành thì gộp code vào nhánh phát hành. Vài phút sau web có bản mới.

| Muốn | Lệnh |
|---|---|
| Xem đang chạy bản nào | `python3 ~/jbam-deploy/jbam_deploy.py status` |
| Xem log | `journalctl -u jbam-deploy -f` |
| Quay về bản trước | `python3 ~/jbam-deploy/jbam_deploy.py rollback game` |
| Deploy lại sau khi sửa file env, hoặc thử lại bản lỗi | `python3 ~/jbam-deploy/jbam_deploy.py redeploy game` |
| Tạm dừng tự động deploy | `sudo systemctl stop jbam-deploy.timer` |

Thay `game` bằng `backend` hoặc `frontend` khi cần.

## Script làm gì với một bản mới

1. Đợi test trên GitHub đạt. Test lỗi thì không deploy. Repo web chưa có test, nên chỉ cần build được.
2. Với game, đợi tới khi không còn phòng chơi nào, tối đa 30 phút.
3. Build. Web cũ vẫn chạy trong lúc này. Build lỗi thì thử lại, sau 3 lần thì bỏ qua bản đó.
4. Sao lưu MySQL và dữ liệu game vào `~/jbam-deploy/backups`, giữ 14 bản gần nhất.
5. Cập nhật database, đổi sang container mới rồi thử truy cập.
6. Không trả lời thì tự quay về bản trước và bỏ qua bản lỗi cho tới khi có commit mới.

Quay về bản trước **không** hoàn tác thay đổi trong database. Cần dữ liệu cũ thì khôi phục từ bản sao lưu.

Bản sao lưu nằm trên chính laptop. Hỏng ổ đĩa là mất cả hai, nên thỉnh thoảng hãy chép thư mục `backups` sang nơi khác.

## Khôi phục dữ liệu

Lệnh này ghi đè dữ liệu hiện tại của website:

```bash
sudo systemctl stop jbam-deploy.timer
zcat ~/jbam-deploy/backups/backend-NGÀY-GIỜ-COMMIT.sql.gz | docker exec -i bam_backend-mysql-1 sh -c 'MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -uroot'
```

## Cập nhật chính script này

Script không tự cập nhật, để commit mới không thể đổi cách laptop deploy:

```bash
git -C ~/jbam-setup pull && bash ~/jbam-setup/tools/deploy/install.sh
```

`config.json` và các file env được giữ nguyên.
