# Mô hình C4 — Studio Game9K

Các sơ đồ Mermaid dưới đây mô tả mã Next.js/Supabase trong repository, không phải cam kết rằng mọi tích hợp đã được kiểm thử E2E hoặc mỗi thay đổi đã triển khai. Trạng thái live cần kiểm tra riêng. Mã tham khảo: [game9k-play, commit b1b0a2b](https://github.com/khanhlegood11/game9k-play/tree/b1b0a2b6b528a8920b42f03840d63a0bc52032f8).

## C1 — Bối cảnh hệ thống

```mermaid
flowchart LR
  S[Studio] -->|Đăng nhập, hồ sơ, gửi game, xem trạng thái| G[Game9K Portal]
  A[Admin] -->|Duyệt hồ sơ và game, tạo và xử lý PR| G
  P[Người chơi / khách] -->|Xem game, Studio công khai, đăng ký quan tâm| G
  G <-->|Đăng nhập Google qua Supabase Auth| AUTH[Supabase Auth / Google]
  G <-->|Lưu và kiểm soát dữ liệu| DB[Supabase PostgreSQL]
  G <-->|GitHub App: PR, trạng thái, merge| GH[GitHub repo công khai]
  GH -->|Commit main kích hoạt build| V[Vercel production]
  V -->|Ứng dụng và catalog đang phục vụ| G
```

Funding chỉ ghi nhận quan tâm, không thanh toán hay đầu tư. Repo công khai: nội dung PR và ghi chú admin có thể công khai; không đưa thông tin bí mật vào đó. Trạng thái merge không tự chứng minh deployment đã phục vụ game.

## C2 — Container

```mermaid
flowchart TB
  B[Trình duyệt: Studio / Admin / Funding / danh bạ] -->|HTTPS| WEB[Next.js UI và API trên Vercel]
  B <-->|Google OAuth và phiên| AUTH[Supabase Auth]
  B <-->|JWT: RLS / RPC| PG[(Supabase PostgreSQL)]
  B -->|JWT + submission ID| EDGE[Supabase Edge: reconcile / check-publication]
  EDGE -->|JWT + ID; xác minh độc lập| API[Next.js API reconcile / publication]
  API <-->|Trạng thái PR và quan hệ commit| GH[GitHub API / GitHub App]
  API -->|Manifest catalog production| WEB
  EDGE -->|Service role: lưu quan sát có kiểm soát| PG
  WEB <-->|Xác thực JWT; RLS và RPC| PG
  WEB <-->|GitHub App phía máy chủ| GH
  GH -->|Merge main, build/deploy| V[Vercel]
```

Browser không chứa khóa GitHub App hay service role. RLS và RPC là ranh giới cấp quyền, không phải nút ẩn trên UI. Edge gọi ứng dụng production để xác minh trước khi ghi quan sát; thông tin có thể cũ hoặc kiểm tra thất bại. Không có webhook đồng bộ tự động.

## C3 — Các thành phần Studio và kiểm duyệt

```mermaid
flowchart LR
  UI[studio-client: form và trạng thái] -->|insert với JWT| SUB[(game9k_submissions)]
  PF[studio-profiles: chủ sở hữu / admin] -->|revision-fenced RPC| PROF[(studio_profiles + history)]
  DIR[studio-directory] -->|RPC chỉ hồ sơ approved| PROF
  SUB -.->|trigger: liên kết hồ sơ approved lúc tạo, nếu có| PROF
  ADMIN[admin review] -->|RPC từ chối / duyệt hồ sơ| SUB
  ADMIN -->|POST create-pr / manage-pr| ROUTE[Next.js admin API]
  ROUTE -->|xác thực admin, claim / finish| SUB
  ROUTE -->|GitHub App| PR[PR trong repo công khai]
  VERIFY[Edge + API kiểm tra publication] -->|đọc PR và catalog đang phục vụ| PR
  VERIFY -->|lưu kết quả quan sát| SUB
```

Đường nét đứt là migration `20261213000000_link_studio_submissions.sql`: chỉ có hiệu lực trên DB đã áp dụng migration đó. Nó lưu ID hồ sơ **approved tại thời điểm insert**, không đổi tên Studio do người dùng nhập, không sửa bản ghi cũ, không tự động cấm gửi khi chưa duyệt, không chứng minh hồ sơ vẫn approved về sau và không liên kết Funding. Không suy ra danh tính lịch sử từ tên tự nhập. Khóa hàng profile khi chụp liên kết nhằm tuần tự hóa với thay đổi/duyệt profile; đây không phải cổng kiểm duyệt game hoặc xuất bản.

## C4 — Mức mã: hồ sơ Studio

```mermaid
flowchart TD
  SAVE[game9k_save_studio_profile] -->|kiểm tra user + revision| PROFILE[game9k_studio_profiles]
  SEND[game9k_submit_studio_profile] -->|draft/rejected → pending| PROFILE
  REVIEW[game9k_review_studio_profile] -->|kiểm tra admin + revision| PROFILE
  PROFILE -->|approved sửa nội dung → pending| PROFILE
  SAVE --> HIST[game9k_studio_profile_history]
  SEND --> HIST
  REVIEW --> HIST
  PUB[game9k_public_studio_directory] -->|chỉ approved, tối đa 8 / trang| PROFILE
```

RLS chỉ cho chủ hồ sơ và admin đọc hồ sơ/lịch sử; danh bạ trả các trường công khai, không có lý do từ chối hay user ID. Lịch sử không phải bằng chứng xác thực ngoài hệ thống.

## Khoảng trống và vận hành

- Chưa đạt tương đương source tham khảo: chưa yêu cầu hồ sơ approved để gửi game; chưa backfill hay chuyển Funding sang ID hồ sơ; chưa có quy trình xử lý hồ sơ cũ trước khi siết điều kiện.
- Kiểm thử PGlite/mocked không thay thế E2E thật với Google, Supabase, GitHub App, Vercel và các vai trò. Cần xác minh trước khi công bố hoàn chỉnh.
- Lịch sử migration production và tên/version trong repo từng khác nhau; đối chiếu trước khi dùng cơ chế tự động áp dụng migration. Không tự động backfill dữ liệu thật theo tên.
- Gia đình hiện là prototype/draft riêng, không phải thành phần Studio đang hoạt động; Pages static tạm dừng workflow deploy.
- Giới hạn bảo mật quan trọng: UI Studio không hiện link PR, nhưng quyền SELECT hiện tại trên bảng submission vẫn cho chủ bài gửi truy vấn trực tiếp `pr_url` qua API. Repo cũng công khai nên PR có thể tìm thấy trên GitHub. Cần thiết kế lại đường đọc admin và xác minh server trước khi thu hồi quyền cột; chưa thể khẳng định link được ẩn ở ranh giới dữ liệu.

- Migration `20261214000000_admin_submission_read.sql` bổ sung RPC chỉ admin để đọc bài gửi, chuẩn bị tách quyền đọc. Chưa thu hồi quyền SELECT cũ; endpoint đồng bộ hiện cũng trả URL PR cho người gọi được cấp quyền. Không coi bước này là đã khắc phục lộ link.
- Giao thức đồng bộ v2 (chuẩn bị triển khai): ứng dụng xác thực chủ bài gửi, kiểm tra GitHub rồi trả nonce và SHA-256 của nonce + URL; Edge đọc URL riêng bằng service role và so khớp trước khi gọi RPC cập nhật có fence. Không gửi URL trong phản hồi v2, nhưng hash không bảo mật URL công khai. V1 còn hoạt động để tương thích với Edge cũ, và quyền SELECT cũ chưa đổi; endpoint và API dữ liệu vẫn có thể lộ URL. Triển khai app v2 trước Edge v2, rồi mới xem xét gỡ v1 sau kiểm thử thật; đường xác minh publication cũng cần được chuyển đổi trước khi thu hồi quyền.
- Edge đồng bộ v2 đã triển khai sau ứng dụng v2; chưa kiểm thử production bằng tài khoản thật. Đường xác minh server tìm PR theo nhánh submission, yêu cầu kết quả duy nhất, rồi đối chiếu URL và trạng thái với RPC có kiểm tra chủ sở hữu/admin trước khi xác minh GitHub. RPC trả boolean nên có thể thử đoán URL; không phải bảo mật bí mật. Quyền SELECT và v1 vẫn chưa thu hồi, do đó link vẫn lộ qua API cũ.
- Thay đổi đang chuẩn bị: bỏ phản hồi v1 chứa URL, đồng thời migration `20261216000000_submission_column_grants.sql` chuyển SELECT sang danh sách cột không gồm `pr_url`. Chỉ áp dụng khi app tương thích đã được promote và Edge v2 hoạt động; `select *` từ client cũ sẽ lỗi. Admin đọc qua RPC, Edge đọc bằng service role. Repo public và RPC so khớp vẫn cho phép suy đoán link; đây không phải bí mật. Cần kiểm thử E2E và phương án khôi phục.
- Tham khảo [Studio directory migration của game9k-play](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/supabase/migrations/20261212000000_studio_directory.sql): sử dụng quyền theo cột và trigger liên kết Studio; không sao chép backfill hoặc điều kiện bắt buộc profile vì khác hành vi hiện tại.
- Danh bạ lấy tối đa 8 hồ sơ từ RPC theo offset; tham khảo cách phân trang trong [game9k-play Studio directory](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-directory.js). Khác nguồn tham khảo, RPC không cung cấp tổng số, nên trang sau có thể rỗng khi tổng chia hết cho 8 hoặc dữ liệu thay đổi; giao diện phải phân biệt trang rỗng với danh bạ hoàn toàn rỗng.
- Tham khảo [Studio admin của game9k-play](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) về tải theo batch và không tin kết quả lặp. `fetchAllPages` dùng chung giới hạn tối đa 100.000 dòng, từ chối phản hồi vượt batch và báo lỗi thay vì hiển thị một danh sách bị cắt như thể đầy đủ. Bản giới hạn không ngăn thay đổi đồng thời gây thiếu/lặp giữa các offset; cần snapshot/keyset nếu đòi hỏi danh sách nhất quán tuyệt đối.
- Tham khảo [Studio Admin game9k-play](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) về kiểm tra danh sách đọc theo batch. Danh sách submission, lịch sử và publication observation từ chối khóa thiếu/trùng; observation còn kiểm tra boolean và thời gian trước khi hiển thị. Việc kiểm tra này không phát hiện được mọi dòng bị bỏ sót do thay đổi giữa các trang offset.
- Tham khảo cách [game9k-play khóa nút duyệt khi đang tải](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js): trong hàng chờ submission, nút tạo/từ chối và thao tác PR bị khóa khi đang tải hoặc lần tải gần nhất lỗi; handler cũng kiểm tra quyền, trạng thái và danh sách hiện tại. Danh sách cũ vẫn hiển thị kèm lỗi để người dùng tải lại, không là bảo đảm chống thay đổi đồng thời phía server.
- Tham khảo [luồng hồ sơ Studio của game9k-play](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-profile.js) về hiển thị kết quả ghi không xác định. Biểu mẫu gửi game giữ bản nháp và khóa gửi lại khi phản hồi không xác định; người dùng phải tải danh sách thành công và xác nhận chấp nhận nguy cơ trùng để mở khóa. Đây chỉ là hàng rào trong phiên giao diện: tải lại không chứng minh yêu cầu trước sẽ không commit muộn, và tải lại trang/đổi thiết bị có thể mất hàng rào. Chống trùng chắc chắn cần idempotency server-side.
- Tham khảo [studio-profile.js của game9k-play](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-profile.js) về deadline và xử lý kết quả ghi không xác định. Gửi game chờ tối đa 20 giây tại client, hủy chờ khi đổi tài khoản/rời trang, và giữ bản nháp khi timeout. Abort không chứng minh transaction bị hủy; vẫn cần kiểm tra trước khi quyết định gửi lại. Mỗi lần tải danh sách mới đều hủy xác nhận kiểm tra trước đó.
- Tham khảo [lịch sử Studio game9k-play](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-history.js) về thông báo lỗi và lịch sử chỉ đọc. Lịch sử hồ sơ tại đây phân trang 8, thông báo lỗi/khôi phục có nhãn và phân biệt trang sau rỗng với lịch sử chưa có sự kiện. Kiểm tra khóa thiếu/trùng chỉ trong trang hiện tại, không bảo đảm snapshot nhất quán giữa các trang offset.
- Tham khảo deadline/uncertain trong [Studio Admin game9k-play](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js). Thao tác từ chối hồ sơ nay ngừng chờ sau 20 giây và báo kết quả chưa xác định, giữ lý do và cho phép tải lại chỉ đọc; đổi tài khoản hoặc rời trang sẽ hủy việc chờ cục bộ. Không tự gửi lại; timeout/abort không bảo đảm server đã rollback và trạng thái tải lại có thể chưa phản ánh một yêu cầu đang chạy.
- Tham khảo xử lý ghi không xác định trong [Studio Admin game9k-play](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js). Khi từ chối không xác định, giao diện khóa tạo PR/từ chối đối với hồ sơ đó; chỉ mở khóa sau lần tải danh sách thành công vẫn thấy pending và admin chủ động xác nhận nguy cơ yêu cầu cũ hoàn tất muộn. Khóa chỉ tồn tại trong phiên giao diện, không phải hủy transaction hay idempotency phía server; đổi trang/thiết bị có thể mất khóa.
- Tham khảo [Studio Admin game9k-play](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) về deadline và phản hồi thao tác không chắc chắn. Tạo/đồng bộ/merge/đóng PR giờ có deadline chờ cục bộ 60 giây, bao gồm đọc phản hồi; kết quả sau dispatch không rõ thì cảnh báo và xóa SHA đã duyệt, không tự thử lại. Việc abort ở trình duyệt không hủy chắc chắn tác vụ ở server hay GitHub; kiểm tra PR và đồng bộ lại trước quyết định tiếp theo.
- Tham khảo [Studio Admin của game9k-play](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) về phản hồi chưa xác định. Nếu hồ sơ từ chối không xác định không còn trong hàng chờ sau khi tải lại, cảnh báo theo mã hồ sơ tiếp tục hiển thị ngoài danh sách thay vì biến mất; không suy ra xóa hồ sơ hay hoàn tất thao tác. Cảnh báo vẫn chỉ tồn tại trong phiên giao diện.
- Tham khảo [Studio Admin game9k-play](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) về thông báo kết quả ghi không xác định. Khi tạo PR không xác định, khóa tạo lại/từ chối cho hồ sơ đó, yêu cầu tải danh sách thành công và admin xác nhận đã kiểm tra, hiểu thao tác cũ có thể hoàn tất muộn trước khi mở khóa. Cảnh báo giữ lại nếu hồ sơ biến mất hoặc chuyển sang danh sách PR. Đây là hàng rào trong phiên giao diện, không hủy yêu cầu hay chứng minh trạng thái GitHub; cần kiểm tra PR thật trước khi tiếp tục.
- Tham khảo [Studio Admin game9k-play](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) về cảnh báo ghi chưa xác định: sau thao tác PR không rõ kết quả, khóa merge/đóng, vẫn cho phép cập nhật trạng thái. Chỉ cho xác nhận mở khóa khi sync PR mở thành công và danh sách được tải lại khớp URL/trạng thái; cảnh báo giữ lại khi PR rời danh sách. Đây chỉ là hàng rào trong phiên: sync là ảnh chụp tại thời điểm đó, yêu cầu cũ vẫn có thể hoàn tất sau, cần xem GitHub thực tế.

### Funding proposal read readiness

The Studio proposal form retains its draft but prevents submission while either its proposal list or its game list is loading or has failed. These client-side checks are advisory: the server RPC remains responsible for ownership and validation, and a successful read is only a point-in-time view. The read/write error-handling approach was informed by the pinned [game9k-play Studio profile](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-profile.js); it is not a guarantee of transactional freshness.

When a Studio funding proposal write has an unknown outcome, the form is locked for the current component session. A successful proposal-list refresh followed by an explicit risk acknowledgement is required to unlock it; failed refreshes do not unlock it. A refresh is only a point-in-time observation and an earlier request may still commit later. This client fence does not replace server-side idempotency, does not persist across sign-out/reload, and cannot prevent duplicates from other clients.

An unknown Funding admin review also fences both decisions for that proposal in the current component session, while other proposals remain actionable. Warnings remain visible even if the proposal moves or disappears. Only a successful refresh showing that same proposal still pending enables explicit acknowledgement; it does not prove the first request will not complete later. This is a UI precaution, not a server-side cancellation or a cross-session guarantee. The pinned [game9k-play Studio admin](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) informed the treatment of uncertain review writes.

For an uncertain admin Funding round creation, the draft is retained and repeat creation is locked until a successful authenticated admin round-list refresh and explicit duplicate-risk acknowledgement. The list may be stale or the original request may complete later; this component-session UI fence is not server-side idempotency and is reset on account change or reload. The pinned [game9k-play Studio profile](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-profile.js) informed the uncertainty handling; no investment or payment is performed.

After an uncertain Funding interest registration, the current session blocks another submission for that round. A bounded owner-and-round self-check must successfully find no registration before explicit duplicate-risk acknowledgement can unlock it; an existing registration, a malformed response, or a failed check keeps it locked. The saved details of an existing registration may differ, and an earlier request may still commit after an absent result. The fence resets on account change or reload and is not server-side idempotency. The pinned [game9k-play Studio admin](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) informed the unknown-write handling. Interest registration is not an investment or payment.

An unknown Funding round-close outcome fences further close actions for that round within the current session. The warning, including the round ID, remains visible when the round is missing or no longer open. Only a successful authenticated admin refresh showing that same round open permits explicit acknowledgement and unlock. This is not cancellation or server-side idempotency: the original request can still complete later, and the fence does not survive a session change or page reload. The pinned [game9k-play Studio admin](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) informed the uncertainty handling.

Funding interest uncertainty is shown above the paginated rounds with the original round name, version and ID, rather than only inside its card. This keeps the warning and self-check accessible if the round moves off-page, closes, disappears, or its refresh fails. Unlock still requires a self-check finding no registration and a successfully available open round; a missing round is not evidence of failure. Only the session keeps these warnings, and checks remain point-in-time. This extends the item-associated uncertainty feedback in the pinned [game9k-play Studio admin](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) to preserve visibility across pagination.

The Funding admin proposal queue supports local, case-insensitive substring search by game title, Studio name or version, combined with the status filter before eight-item pagination. Changing either resets the page. This searches only the currently loaded snapshot and does not alter authorization or issue a write; stale/error guidance remains in force. The pinned [game9k-play Studio directory](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-directory.js) informed the bounded paginated list presentation, not a server-side search feature.

The Funding round list offers local case-insensitive search by game, Studio or version before eight-item pagination. It searches the loaded snapshot only, resets pagination when edited, and does not show a definitive empty-search result when the round read failed or is loading. Per-round uncertain warnings stay above the filtered list. The paginated list presentation was informed by the pinned [game9k-play Studio directory](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-directory.js); search does not change server authorization.

The public Studio directory validates each eight-row RPC page before rendering: IDs must be unique nonempty strings, names and descriptions strings, and website either a string or null. A malformed page is an error, not an empty directory or a partial success; malformed website URLs are not rendered as links. This adapts the duplicate/missing ID check in the pinned [game9k-play Studio directory](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-directory.js) to this project's server-paged public RPC. Validating each page does not guarantee snapshot consistency across offset pages.

Studio profile history validates IDs and renderable field types for each eight-event page before display. An invalid row fails the entire page with a retryable read error, while an unparseable date string is omitted from display. This builds on the bounded read and explicit error handling in the pinned [game9k-play Studio history](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-history.js). Independent offset pages do not provide a consistent snapshot under concurrent changes.

Studio profile writes with unknown outcomes retain a session-only action fence for the owner form or the affected admin profile. A successful subsequent profile-list refresh and explicit acknowledgement are required before retrying an affected action. The owner form keeps its unsaved draft during that refresh, so it can differ from the observed server state; users must compare before retrying. The original request may still complete after the refresh, and changing account or reloading removes the fence. This is not server-side idempotency. The bounded write and uncertain-result handling in pinned [game9k-play Studio profile](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-profile.js) informed this approach.

For admin profile review, unknown results are tracked per profile rather than blocking unrelated profiles. The warning preserves the original profile name, ID and attempted decision across filtering and pagination; after a successful refresh it shows the matching profile's current status and revision. If the profile is absent, its actions cannot be unlocked, while other profiles remain available. Even a successful refresh and explicit acknowledgement cannot rule out the earlier request completing later. The item-associated feedback pattern was informed by the pinned [game9k-play Studio admin](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js).

The admin Studio profile list can be searched locally by name and filtered by status before eight-item pagination; changing either resets the page. Search covers only the successfully loaded snapshot and does not change access control or trigger a write. Uncertain review warnings remain above the filtered list. Status filtering and pagination were informed by the pinned [game9k-play Studio admin](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js); that reference is not a server-side search implementation.

Admin submission review now has a session-only summary of uncertain rejection, PR creation and PR-management actions above the paginated lists, with submission IDs and the current title when available. The detailed warning and acknowledgement remain on the relevant card, or in the existing missing/moved fallback. The summary does not retry or resolve any action, and a read still cannot rule out a late commit. This extends item-associated feedback in the pinned [game9k-play Studio admin](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) to make off-page uncertainty visible.

The Studio's own submission list can be locally searched by game or Studio name and filtered by status before eight-item pagination. Search uses only the owner's loaded snapshot and never fetches PR URLs; it does not change the game choices used by Funding proposals. Empty-search feedback is suppressed during an incomplete or failed read. Status filtering and pagination were informed by the pinned [game9k-play Studio admin](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js); this is not a server-side search.

Admin can search both game review and PR lists locally by game or Studio name before their separate eight-item pagination. Each list resets to page one on a search change; no-match messages are suppressed while reads are incomplete or failed. Uncertain-action summaries remain outside the filtered lists. Pagination behavior was informed by the pinned [game9k-play Studio admin](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js). Search only covers the loaded snapshot and does not replace server authorization or GitHub review.

An admin can navigate from the uncertain-action summary to a currently loaded submission: the control clears the local search, opens the appropriate queue/PR page, and focuses the card without issuing a write or unlocking an action. The control is unavailable while the list is loading, failed, or missing that ID. It uses the currently observed list and may lead to a different list after a status change; all existing refresh and acknowledgement checks still apply. The item-associated review cards and pagination in the pinned [game9k-play Studio admin](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) informed the navigation.

Studio profile guidance explicitly distinguishes approved-directory visibility from game-submission eligibility: authenticated users can submit without an approved profile, and suspending a profile hides it from the directory and blocks profile editing but does not itself block game submission. No enforcement policy was added. The pinned [game9k-play Studio admin](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) was reviewed for its suspension confirmation pattern; its different submission eligibility assumptions were not copied.

Submission reads additionally reject present display fields that are not renderable strings (or null for nullable fields), before Studio or admin renders or acts on the list. Missing optional/legacy fields are not treated as proof of completeness. Invalid URL strings remain subject to the existing safe-link renderer. The page reports a read error rather than rendering a partial list; detectable duplicate IDs remain rejected. The pinned [game9k-play Studio admin](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) informed fail-closed list handling; offset pagination still does not guarantee a consistent snapshot.

Submission review history validates event identifiers and renderable event fields before showing any events. Malformed or failed history reads show a retryable error rather than an empty or partial history; a retry reloads the existing Studio data without writing. Unknown status text is displayed literally, and unparseable date strings are omitted. As with the pinned [game9k-play Studio history](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-history.js), history is read-only; offset batches cannot establish a consistent snapshot under concurrent changes.

Admin Funding registration reads validate the selected fields and duplicate IDs before using a batch; malformed results produce a generic read error without exposing registration content in that error. A previously loaded list remains marked potentially stale after a failed refresh, and an empty filtered result is not asserted while the read is failing. Registration data is still private and represents interest only, not payment or investment. The pinned [game9k-play Funding list validator](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/lib/funding-list-integrity.js) informed ID checks; this additionally validates registration display fields, without claiming offset reads form a snapshot.

Funding round reads validate their rendered fields and recognized draft/open/closed statuses before accepting a batch. Invalid or unknown statuses are treated as read errors rather than silently labelled closed. The previous verified list, if present, remains marked potentially stale and registration/close actions remain fenced until a successful reload. This extends the pinned [game9k-play Funding list validator](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/lib/funding-list-integrity.js), which checks IDs; offset reads are not a consistent snapshot, and this is not a database constraint or deployment change.

Funding proposal reads validate IDs, display fields and known pending/approved/rejected states before using the batch for display, advisory duplicate checks, prefill or review. Malformed data yields an error; previously loaded proposals are marked potentially stale, with submit/review fenced until a successful read. Optional review fields may be absent or null and invalid date strings are not displayed. This extends the pinned [game9k-play Funding proposal component](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/funding-proposals.js), which checks list IDs. Offset reads remain non-snapshot and database authorization/uniqueness remain authoritative.

Studio profile reads validate profile display/revision fields and recognized status before accepting a list. The admin read also rejects distinct profile IDs with the same owner because the profile table permits only one profile per user. This prevents an inconsistent paged read from enabling review or acknowledging an uncertain action; successful reload and explicit acknowledgement are still required. The pinned [game9k-play Studio admin](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) informed list-integrity checks; offset reads still cannot prove a snapshot, and no database changes are made.

The admin submission RPC returns the PR field as well as the status. Admin reads now require an explicit null or nonempty string for that field and a nonempty status: an omitted/empty PR value is not evidence that no PR exists, and cannot unlock uncertain rejection or PR-creation actions. The owner read continues not to select or require PR URLs. Invalid nonempty URLs remain non-links and cannot pass canonical PR action checks. The pinned [game9k-play Studio admin](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) informed fail-closed list handling; a valid offset read still cannot prove a snapshot or prevent a late write.

A Studio publication check has a 20-second local deadline and per-item cancellation on session change/unmount. A timeout does not imply that the Edge operation rolled back: it may still finish and persist an observation. The UI reports an unknown result, offers a read refresh and does not automatically retry. A late response cannot update a later session or replace a newer in-component result. The pinned [game9k-play Studio client](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-client.js) informed publication checks; bounded waiting is local only. Database observation ordering remains authoritative, and neither a point-in-time check nor timeout proves current deployment state.

Publication-check failures now create an item-scoped, session-only uncertainty warning outside the filtered/paginated list. Retrying that check requires a successful refresh of both submission and saved-observation reads, the item still being merged, and explicit acknowledgement that the previous request can still complete. A missing item or failed read cannot unlock it; the warning survives local search. Refresh and acknowledgement do not prove rollback or prevent a late result, and the warning is not durable across sessions. The pinned [game9k-play Studio client](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-client.js) was consulted for publication check and feedback flow; no server changes are included.

Studio reconciliation requests have a 20-second local deadline. A timeout or unconfirmed response creates an item-scoped, session-only warning and blocks reconciliation and publication checks for that item. A successful submission-list refresh with the item still in a PR state and explicit acknowledgement are required to unblock; the warning remains visible across search, failed reads and missing items. A previous request may still complete after refresh or acknowledgement; these local controls do not guarantee rollback or a snapshot. The pinned [game9k-play Studio reconciliation flow](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-client.js) was reviewed; no server or Supabase changes are made.

From session-only Studio publication/reconciliation warnings, “Show submission” clears local filters, selects the appropriate eight-item page and focuses the matching card, without retrying, acknowledging or changing any data. The button is disabled while loading, after submission-read failure or if the ID is absent from the observed list. The pinned [game9k-play Studio client](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-client.js) informed item-based pagination; list reads remain point-in-time rather than snapshots.

A successful reconciliation followed by a failed, missing or mismatched list refresh now identifies each affected submission and labels the status returned by reconciliation separately from the current list. The “Show submission” control navigates only when that ID is in a successfully loaded list; it does not retry or resolve anything. Each warning clears only after a later successful list read matches that submission and status. This builds on the pinned [game9k-play Studio reconciliation flow](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-client.js); status and navigation remain point-in-time observations, not deployment proof.

If a Studio submission-list refresh fails, retained cards may be stale: reconciliation and publication checks are disabled until a successful submission read. Existing cards and error/retry feedback remain visible, and a failure of the separate saved-observation read alone does not prevent a fresh individual check. This is a client-side stale-read fence, not server authorization or a guarantee against changes after the read. The pinned [game9k-play Studio client](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-client.js) was reviewed for the corresponding reconciliation and publication actions; no Supabase changes are made.

Admin list-refresh errors explicitly mark retained queue/PR cards as potentially outdated. Existing client gates keep review and PR actions disabled while that read is failing; rejection and PR creation additionally require the current observed PR field to be null. This is not server authorization or proof the data cannot change after a read. The pinned [game9k-play Studio client](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-client.js) was reviewed for comparable admin actions; no Supabase changes are made.

Admin profile-review uncertainty warnings offer a “Show profile” control that clears local name/status filters, opens the appropriate eight-item page and focuses the profile card. It does not issue or acknowledge a review, and is disabled while loading, on a failed read or when the profile is absent. The pinned [game9k-play Studio admin](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-admin.js) informed item-based pagination. Navigation uses the currently loaded list, not a consistent database snapshot.

Admin Studio profile review controls expose the relevant profile name and ID as an accessible description, including the reason field and uncertainty-warning actions. This helps distinguish repeated labels and duplicate names without changing review authorization or acknowledging an uncertain write.
Admin profile history disclosure, retry, and pagination controls also reference the profile description; history remains read-only and is fetched only when opened.
Profile history only displays a result for its current profile, page and retry attempt. While opening or changing pages, it shows loading instead of a previous page or a false empty result; cancelled or late reads cannot replace the current view. Offset pagination still does not guarantee a consistent snapshot under concurrent changes.
A Studio submission-history refresh is not considered successful until that history read itself completes. If an earlier access or submission read times out, retained history is hidden and the read-retry message appears rather than presenting old events or an empty history as current.
Stored publication observations remain unavailable until their own read completes during a Studio refresh; a timeout in an earlier stage cannot clear the observation warning or count as a successful check. A fresh individual publication check is still allowed when submission data is current, even if the observations list failed.
Funding interest registrations are marked unavailable at the start of a refresh until their own admin read succeeds. If an earlier round read times out, retained registrations remain visible with the existing stale-list warning; an empty prior list is not presented as a confirmed empty result. Retrying performs reads only.
Funding registration cards and round-filter labels only resolve game titles and versions from a successfully refreshed round list. While rounds are loading or unavailable they use the existing neutral missing-information label and round ID, retaining the selected filter; this does not claim that a round was deleted.
Admin Funding proposal uncertainty warnings can navigate to the matching loaded proposal: the action clears the local search and status filter, opens its eight-item page and focuses the card. It neither retries review nor acknowledges uncertainty, and is disabled during loading, read failure or when the proposal is absent.
Funding review uncertainty warnings report the proposal status observed in a successful latest refresh, or explicitly say it was not found. A failed refresh clears the prior observation. Only a refreshed pending proposal allows explicit acknowledgement; even then, the previous request may still complete later.
After a successful admin proposal review response, a session-local per-proposal fence remains until a valid refresh shows the expected approved or rejected status. A missing, mismatched or failed read retains a separate warning and blocks another local review; other proposals remain usable. This is not a server authorization or snapshot guarantee.
A successful Funding proposal submission response creates a session-local same-game/version fence until a valid proposal list contains the returned ID with the expected owner, game and version. Missing, mismatched or failed reads retain a warning; other versions remain available. An empty returned ID is treated as an uncertain outcome. This local guard does not replace server-side uniqueness or establish a snapshot.
Studio proposal reads validate that every returned proposal belongs to the current user before rendering or clearing session fences; a mixed-owner batch fails as a whole with a generic error. Admin reads permit multiple owners. This is client-side defense in depth, not a substitute for Supabase RLS or protection against data already delivered to a browser.
Funding submission uncertainty and post-success refresh warnings identify the game title, game ID and submitted version captured at the time of the request. Editing the draft does not change the uncertain-request context; it is session-only and cleared on acknowledgement or successful matching read as appropriate.
Studio can search its loaded Funding proposals by game, Studio or version before eight-item pagination. Search is local to the validated loaded list, does not submit or alter a draft, and a failed read does not produce a false no-results message.
Studio may filter its locally loaded Funding proposals by pending, approved or rejected status as well as search, before eight-item pagination. The default is all statuses; duplicate checks and session warnings still consider the full validated list, not only visible cards.
For an uncertain Studio Funding submission, a successful proposal refresh shows the count of exact owner/game/version matches across all statuses, including rejected proposals. The count is a point-in-time observation, not proof of the uncertain request's outcome; failed or in-progress reads clear it. Comparison trims ASCII spaces as the server's btrim does, without claiming database collation equivalence.
The Funding submission RPC returns a PostgreSQL UUID. An empty, non-UUID or non-string success response is treated as an uncertain outcome, preserving the draft and requiring refresh plus explicit acknowledgement; malformed responses do not prove rollback or trigger an automatic retry. This tightens the string-only response check in the pinned game9k-play proposal flow.

## Checklist tự kiểm tra trước khi gửi

Studio có checklist tùy chọn về khả năng truy cập URL, thiết bị, lưu tiến trình,
quyền nội dung và tính ổn định của liên kết. Tham khảo các nguyên tắc kiểm thử
trong [Poki requirements](https://developers.poki.com/guide/requirements-quality),
nhưng không yêu cầu SDK hoặc quảng cáo Poki. Đây là hướng dẫn tự kiểm tra, không
phải kiểm định tự động, điều kiện bắt buộc, xác minh an toàn hay bằng chứng quyền
sở hữu. Form vẫn gửi URL thay vì tải lên build; URL và nội dung có thể công khai
khi được đưa vào PR. Không thay đổi RLS hoặc quy trình xuất bản.

Đối chiếu thêm [studio-client.js của game9k-play tại b1b0a2b](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-client.js): nguồn tham khảo cũng kiểm tra cú pháp URL và gửi liên kết qua bảng submission, không phải bằng chứng có upload build hoặc quét an toàn. Checklist có bản dịch cho 12 ngôn ngữ của ứng dụng; không thay đổi điều kiện kiểm tra hay xử lý form.

Gợi ý định dạng URL được hiển thị trước khi gửi và liên kết với cả hai trường
URL qua `aria-describedby`; khi trường lỗi, mô tả gồm cả gợi ý và thông báo lỗi.
Quy tắc không đổi: kiểm tra cú pháp không xác minh đích, quyền sở hữu hay nội
dung. Cách kiểm tra trước insert được đối chiếu với
[studio-client.js của game9k-play](https://github.com/khanhlegood11/game9k-play/blob/b1b0a2b6b528a8920b42f03840d63a0bc52032f8/app/components/studio-client.js).
Kiểm thử Chromium cục bộ với Supabase giả lập đã kiểm tra checklist mở/đóng,
liên kết mô tả hướng dẫn và lỗi, giữ bản nháp khi URL không hợp lệ, không gửi
cho tới khi sửa và bấm gửi. Đây không phải kiểm thử đăng nhập hay ghi dữ liệu
thật trên production.

Submission rejection, Funding proposal review and Funding round closure RPCs
return PostgreSQL void. Their UI now accepts only the expected successful SDK
response envelope with null data; a malformed or missing response is treated
as an unknown write outcome and uses the existing item-specific refresh and
acknowledgement safeguards. It is not automatically retried and a later read
cannot prevent a delayed write from committing. These client-side checks do not
prove server authenticity or replace database authorization. Local browser
coverage intercepts fictional HTTP responses and is not a real PostgREST test.

The Studio game, Funding round and Funding interest inserts use the Supabase
SDK's default minimal return. The UI checks for a successful response envelope
with null data before reporting success or clearing a draft. Any unexpected
response is handled by the existing uncertain-write flow rather than retried;
it does not establish rollback, and a refresh or self-check is not a fence
against a delayed commit. The SDK and browser tests use fictional intercepted
responses, not real PostgREST or production writes.

During admin Funding round creation the round fields are temporarily disabled
and a localized pending status is shown. This prevents edits made while the
request is in flight from being erased by a successful response. After the
request and its refresh complete, fields are editable again; an unknown outcome
preserves the draft and remains separately fenced against another write.

An edited Funding round creation draft (including a changed status or whitespace),
pending creation, or uncertain creation requests a browser beforeunload warning
and a localized confirmation before voluntary sign-out or following shared
header/footer navigation away. Cancelling does not dispatch sign-out or leave.
The browser controls unload prompts; same-page/modified clicks, history navigation,
other links and external account changes are not fully guarded. This is not
autosave, server cancellation, idempotency or a guarantee that a delayed write
will not complete. Interest-registration drafts use a separate warning; other admin actions are not
covered by this round-specific warning.

Unsent Funding interest form edits, pending registrations and uncertain outcomes
request unload, shared-navigation and sign-out warnings. A successful response
records the exact submitted input as a session-local baseline; edits made while
the request was pending remain unsent drafts and are not cleared. Success
feedback is hidden when current values differ from that baseline. This baseline
is not a read of the database or proof of a durable registration, and it resets
on account change or reload. Warnings also apply to drafts on filtered or hidden
rounds. Browser-controlled unload, history/programmatic navigation, modified
clicks and external account changes retain the limitations described above; no
autosave, server cancellation or automatic retry is introduced.

After a successful interest-insert response the current component session blocks
another registration for the same round and explains that later edits are not
submitted updates. Other rounds remain usable; edited text is preserved. The
local fence is reset on identity change or page reload and does not detect
registrations from previous sessions or other devices. The database's unique
round/user constraint remains authoritative. A successful-looking response and
this local fence are not proof of the current remote record or its content.
The interest registration browser suite also simulates a cross-tab account
change while an intercepted write is held. The old account's late local result
cannot fence the new account or restore its draft. This does not cancel a write
that reached a real server and does not test real Supabase authentication.

On an open Funding round, a signed-in user can voluntarily check for their own
existing interest registration before submitting. The bounded read requests only
an ID scoped to the current user and round. An observed registration disables
another insert for that round in the current session; failed subsequent checks
keep that local fence, while a later successful empty check removes it. Other
rounds remain independent. The displayed result is point-in-time, may not match
currently typed content and is not a guarantee against a concurrent registration;
the database constraint remains authoritative. This is not an automatic
preflight, an update function, or an authenticated production end-to-end test.
The check accepts only a successful SDK response with at most one UUID-shaped
ID; malformed envelopes or IDs are shown as check errors and cannot unlock an
uncertain write or clear an observed-registration fence. Browser tests also
simulate an account switch while a fictional check is in flight; its late
response cannot apply to the new account. These validations do not establish
server-side identity, authorization, freshness or record contents.
A synchronous shared-action gate also prevents a self-check from starting in
the same event turn as an interest write before React's busy state renders.
A same-round check already in progress blocks a subsequent write locally. The
browser regression uses intercepted fictional requests and does not cancel or
serialize operations on other tabs, devices, or the server.
The Funding interest submit handler also checks the active list-load scope
synchronously, so a refresh started in the same event turn cannot submit using
the previously displayed round status before the loading state renders. A
failed refresh still blocks registration; drafts remain in component memory.
This local check does not guarantee the round stays open after a successful
refresh; server-side round-close enforcement remains necessary.

Interest values that differ from the session's confirmed snapshot can be
viewed and manually copied from a collapsed recovery section, including when
rounds are filtered, closed, missing or fail to load. The read-only section
identifies each round by ID and uses currently available round metadata only.
It does not save, submit, update, or establish whether the server received the
values. It is cleared on account change and lost on reload. Confirmed unchanged
values are not listed as drafts; uncertain writes can still have reached the
server. Browser coverage uses fictional intercepted responses.
Each recovered interest draft can be discarded from the page after explicit
confirmation. The action clears only that round's current local form values;
it does not cancel, delete or alter an already dispatched server request, its
uncertain-outcome warning, or any other round. It is blocked while a shared
write/action is pending, including before the busy state is rendered, and is
fenced against an account change during confirmation. It is not undoable.
After a confirmed discard, a localized polite status identifies the round and
clarifies that submitted requests are unchanged. If the removed discard
button held focus, focus moves to the Funding rounds heading; cancellation or
an obsolete account action does not intentionally move it. The notice clears
on later interest edits or identity change. Keyboard focus and text are tested
in a mocked browser; actual assistive-technology announcement varies by
browser and screen reader.

The local Funding interest database regression loads repository migrations in
isolated PGlite with fictional identities. It checks owner-only reads (including
forged filters), admin visibility, missing identity, anonymous denial, per-round
uniqueness, insert column restrictions, size constraints, no client update or
delete/upsert, and retention of an owner's registration after round closure.
A read-only inspection of production catalog metadata also found RLS enabled,
matching owner/admin read and owner/open-round insert policies, the unique
round/user constraint, expected grants, and the enabled close-fence trigger.
These metadata checks do not read registration contents and are not a real
JWT/PostgREST or production write test. PGlite does not establish concurrent
PostgreSQL lock behavior. The optional `funding-interest-close-concurrency.test.js`
was also run successfully against an isolated local PostgreSQL instance: it
exercises close/insert ordering, same-user duplicate inserts, rollback, and
independent rounds. It requires local server binaries and does not test Supabase
networking or authentication.

For uncertain Funding interest writes, a synchronous per-round check fence also
invalidates an earlier absent result as soon as a newer self-check starts, and
records the newer result before React renders it. The risk-acknowledgement
unlock requires both the rendered absence and this fence, plus an available
shared action gate. A failed or found newer check cannot be bypassed using an
older rendered handler. The fence resets on account change and is local to the
mounted page; an absent read still cannot prove a delayed write will not commit.

Funding actions now consult a synchronous, session-local copy of the most
recently validated round statuses and admin-check result as well as rendered
state. Refresh or an auth-session event invalidates it immediately; failed or
malformed round reads do not restore it. Register/close require the latest
snapshot to show the round open, admin writes require its admin result, and a
close confirmation rechecks both after the dialog. The uncertain round-create
unlock also synchronously invalidates its prior refresh acknowledgement when a
new refresh starts. Unit tests cover state transitions and a fictional browser
exercise starts a refresh during the close confirmation. These safeguards do
not establish current server state, guarantee admin authorization, prevent
cross-device races, cancel dispatched requests, or make offset pagination a
transactional snapshot; database policies and close enforcement remain vital.

Funding proposal actions also use a synchronous copy of the latest validated
proposal read, invalidated as soon as refresh starts and on component cleanup.
Submissions check that copy for known active versions; reviews and copying a
rejected proposal compare the displayed proposal fields against it, including
after confirmation. A re-entrant review cannot dispatch a second request after
the first has acquired the action lock. The uncertain submission unlock also
requires the latest completed refresh acknowledgement synchronously. Browser
tests use fictional traffic and exercise refresh-during-confirmation and
re-entrant review; they cannot establish production timing, authentication, or
remote state. Reads are advisory and point-in-time, and server constraints and
RPC authorization remain authoritative.

The optional `funding-proposal-concurrency.test.js` was run against an isolated
local PostgreSQL instance with fictional identities and repository migrations.
It exercises concurrent case-insensitive active-version inserts, competing
approve/reject decisions, and rollback of both insert and approval. It does
not exercise production Supabase, PostgREST or real authentication.

The proposal component additionally consults its parent synchronously before
starting a write, copying a rejected proposal, or acknowledging an uncertain
result. Parent session changes and parent refreshes invalidate a local context;
Studio actions require a successfully validated game list and matching displayed
game identity/title/Studio, while admin actions require the latest admin check.
The parent's active load also blocks these actions. A mocked browser test
starts a parent refresh during copy confirmation and in the same event turn as
proposal submission, verifies no request or draft overwrite, then verifies
normal submission after refresh. Another mocked test starts an admin refresh
during review confirmation and returns a denied admin check; no review is sent.
This local check is not remote authorization,
a transactional read or a guarantee against actions on other devices; it does
not cancel a request that has already been sent.

Account-scoped Studio profile and proposal components now include a local
identity-transition epoch in their keys. Even if A → B → A auth events are
batched into one React render, the old components are replaced and their local
account-specific drafts and fences do not carry into the new session. A
same-account token refresh does not increment this epoch. Proposal callbacks
also capture the parent identity revision at render; stale callbacks and late
read/write responses cannot update the new proposal component. The mocked
browser test reproduced the batched-transition draft retention before this
change, then verified draft reset, same-account refresh preservation, and a late
fictional write response against a later draft. A dispatched write may still
commit remotely; session-local uncertainty does not persist across accounts or
reloads, and server-side ownership and uniqueness remain authoritative.

Parent Studio action handlers also retain the identity revision from the render
that created them. Capturing a fresh guard only when the handler runs would
mistake an old A handler for the new A after a batched A → B → A transition.
A fictional browser regression reproduces that ordering using a game form and
checks that no old-draft insert is dispatched; a newly rendered form still
submits after a same-account token refresh. This only fences handlers that use
this guard, and cannot retract requests already dispatched to the server.

The profile component also consults the parent's current session and, for admin
review, the latest parent admin-check context before starting a write and again
at actual dispatch. A fictional browser test starts a parent access refresh
inside the review confirmation and confirms no review is sent when admin access
is subsequently denied. Its already-dispatched requests remain uncertain when
responses are lost; this local gate is not authorization.

PR creation now captures the parent load generation before retrieving the
session, rechecks it and the active load before dispatch, and avoids replacing
a newer refresh with its own cleanup refresh. If a refresh starts after a
request is dispatched, even a successful-looking late response is presented as
uncertain until checked; the request cannot be recalled. Mocked browser tests
cover both orderings, not actual GitHub or production Supabase writes.
A parent refresh already underway when PR creation becomes uncertain cannot
unlock the acknowledgement, even if its submission read finishes afterward;
a subsequent successful refresh is required. As elsewhere, that read is only
a point-in-time observation and cannot guarantee an in-flight write will not
commit later.

The same generation-based acknowledgement rule now covers uncertain rejection
and PR creation, with a synchronous per-item fence independent of React's
render timing. Starting a refresh or receiving an auth event invalidates an old
acknowledgement immediately; only a later successful, matching list read can
enable the explicit unlock. A mocked regression starts a list read before a
rejection becomes uncertain and checks that it cannot unlock, then exercises a
same-turn auth event and click on the formerly enabled button. The read and
unlock do not prevent a delayed server write from committing.

Admin review actions also compare their displayed submission status and PR URL
with a local snapshot installed from the most recent validated admin list. A
refresh or auth event invalidates that snapshot synchronously. State-machine
and source-wiring tests cover the narrow response-to-render ordering; the
snapshot is not a transaction, remote authorization, or a cross-device lock.

Uncertain PR sync, merge, or close actions now have a synchronous per-item
fence as well. Only a confirmed sync followed by a successful matching admin
list refresh enables acknowledgement, and any later refresh or auth event
immediately invalidates that acknowledgement. A mocked browser regression
reproduced an old enabled button being clicked in the same turn as an auth
event and confirms the warning remains until another sync and read. The sync
read is point-in-time and cannot roll back a request already dispatched.

The reviewed PR head also has a synchronous copy, cleared or retained whenever
the rendered copy changes. Merge checks that the displayed SHA still matches
it after confirmation, after credential lookup, and immediately before fetch.
Source-wiring tests cover these narrow pre-render checks; GitHub's expected-SHA
check remains authoritative, and no GitHub operation was made in these tests.
A separate mocked confirmation path starts an auth refresh inside the merge
confirmation and verifies that no merge request is sent. It does not exercise
real GitHub, or prove the server cannot change the PR after the local read.

An uncertain PR management action is now bound to the canonical PR URL that
was acted on, rather than only to the submission ID. If the same submission
later displays a different PR, syncing that replacement cannot acknowledge the
older action. The warning identifies the original PR and explains the mismatch
in all supported languages, including when the submission's PR is missing.
If the original PR never returns to this session's list, this conservative UI
does not provide an unlock path; inspect the original directly. Warnings and
fences remain session-local and do not survive reload or account change.
A mocked browser test exercises original → replacement → original and verifies
that only the original can be synced for acknowledgement; it makes no actual
GitHub requests.

Studio game submission now has a synchronous mounted-session outcome fence.
Uncertain writes block another submission immediately; a confirmed write also
blocks the old rendered form until the reset is committed. An auth event or
new load invalidates the previous check synchronously, and acknowledgement
requires the latest successful submission-list check, the same session, and an
available action gate. A fictional browser test reproduced a stale enabled
acknowledgement clicked in the same turn as a token refresh, then verified the
draft remains and a later explicit check unlocks it. The narrow confirmed
response-to-render ordering is covered by the local state-machine test. This is
not server idempotency; an already-sent write may still commit, and the fence
is lost on reload or account change.

Studio profile writes now retain a synchronous confirmed-result fence until a
successful profile read, so a direct form submit cannot repeat a confirmed save
before the disabled UI catches up, and a failed refresh cannot clear it. A
refresh cannot start through a stale handler while a profile write holds the
local lock. Profile uncertainty acknowledgements also record the auth-event
revision of the validated read; a later auth event or a newer failed read cannot
use an old enabled button to unlock it. Mocked browser tests cover repeated
submit, a same-turn refresh during a pending write, failed refresh, and a
same-account auth event during acknowledgement. These are local safeguards, not
server idempotency; already-dispatched requests can still complete.

On a same-account admin auth refresh, the profile component is retained but
hidden while access is checked. Its warnings survive; after access is confirmed,
a fresh profile read is required before review actions. A definitive admin
denial or an actual identity transition drops the retained component. Mocked
browser coverage checks the hidden state, delayed profile read, A → B → A reset,
and denied access. Retention is only for this profile component: other admin
children may still remount, and session-local state is not durable across reloads.

Profile save/submit/review handlers additionally compare the displayed profile
with a synchronous copy of the latest validated profile read, including identity,
revision, status and displayed fields. An empty create form is accepted only
when the latest validated owner read was also empty. Refresh invalidates the
copy before awaiting data, and review checks again after confirmation and before
RPC dispatch. State-machine and source-wiring tests cover the narrow stale-card
ordering; server-side revision checks and authorization remain authoritative.

### Admin proposal review during session refresh

For the same account, the admin proposal panel remains mounted but hidden while access is being checked. Its per-proposal uncertain and confirmed-review fences and rejection-reason drafts survive the check; a denied access result or account/epoch change discards the panel. The next authorized proposal read is tied to the current auth-event revision, and an uncertainty acknowledgement must match that revision. A read can only clear or check fences that existed when it started, so an older read cannot resolve a later review result. These safeguards are session-local: they do not cancel a dispatched RPC, survive reload or identity changes, or make a point-in-time read an idempotency guarantee.

### Owner proposal reads across auth refresh

The Studio proposal panel also associates its validated list and uncertainty acknowledgement with the auth-event revision. A same-account refresh preserves the draft and warning, but the prior observation cannot unlock the form or authorize copying/sending; after the parent game context is ready, the panel re-reads the owner's proposals. Reads that finish for an older revision or while the parent context is unavailable are discarded. A read only clears confirmed-submission fences present when that read began. A failed read still requires an explicit retry; observations remain point-in-time checks, not a guarantee that a previously dispatched RPC cannot complete later.

While a revision-mismatched proposal list is awaiting refresh, previously rendered rows are labeled potentially stale, the empty-list message is suppressed, and old uncertainty observations are hidden until a current read completes. These labels and local button guards complement, rather than replace, the dispatch-time checks.

### Interest checks across refresh

An auth event or a funding-round refresh synchronously cancels outstanding self-checks and invalidates prior absence acknowledgements. While the round snapshot is unavailable, self-check is disabled; once a validated round list is available, a new self-check is required before acknowledging an uncertain registration. A previously observed registration remains a conservative local block even across refresh or a later check failure, and is labeled as a previous observation rather than a current guarantee; only a later successful absence check clears that observation. Drafts and uncertain-write warnings remain in the same-account session. Self-checks are point-in-time observations and do not cancel or prove the outcome of an earlier write.

An interest registration also rechecks the synchronous round snapshot immediately before transport dispatch. If a refresh or session change invalidates the round between the click and the deferred dispatch, no insert is sent and the draft is retained without claiming an uncertain write. Once dispatch has begun, an error or timeout remains uncertain; the client does not assume an abort rolled back the server.

### Deferred Funding write dispatch

Proposal submit/review and funding-round create/close recheck their synchronous account, permission and validated snapshot gates inside the deferred transport callback, not only at the click or confirmation. A same-turn refresh can otherwise invalidate the context before the request is sent. If this recheck fails before dispatch, the draft remains intact and the UI does not report an uncertain write. If dispatch has started, a timeout or unconfirmed response remains uncertain; these local gates cannot retract an already-sent request or replace database authorization and constraints.

### Confirmed round closure and stale lists

A confirmed close installs a per-round local fence before the follow-up read. The same session cannot repeat the close or register interest against that round while the read is missing, fails, or still reports it open. A localized notice remains until a later validated admin list read (started after the fence existed) observes that round as closed; unlike an uncertain write, this confirmed fence has no acknowledgement override. A different account, reload, or another client is outside this local fence, and server-side closure/interest serialization remains authoritative.

### Confirmed creation without a returned round ID

A confirmed minimal round insert now records a session-local fence for the exact submitted fields and the IDs in the validated round snapshot immediately before dispatch. It blocks re-submitting that exact form until a later validated admin read, started after the fence, sees a matching round with a previously unseen ID; other draft values remain editable and can be submitted. Failed, missing, stale, or pre-write reads do not clear the fence, and the warning is hidden during access re-checks. A matching new ID is merely a point-in-time observation: another actor could have created a similar row, and status or content can change. The API does not return the created ID, so this is not proof of attribution or server idempotency. A future server change returning an authenticated ID or supporting idempotency would be needed for stronger guarantees. Fences are session-local and may remain conservative until reload or a matching observation.
