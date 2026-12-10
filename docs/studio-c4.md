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
