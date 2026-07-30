# Süreç Motoru (Workflow Engine)

Camunda / Flowable / Zeebe gibi hazır BPM motorlarının arka planda nasıl çalıştığını deneyimlemek amacıyla sıfırdan tasarlanmış, JSON tabanlı süreç tanımlarını yorumlayıp çalıştırabilen bağımsız bir **süreç motoru** ve bu motoru kullanan bir **React** demo istemcisi.

Motor; süreç tanımlama, süreç örneği başlatma, kullanıcı görevleri (user task), koşullu dallanma (exclusive gateway), otomatik görevler (service task) ve tarihçe/audit kaydı gibi temel BPM kavramlarını destekler. Hiçbir hazır süreç motoru kütüphanesi (Camunda, Flowable vb.) kullanılmamıştır; ilerletme mantığı (state machine), koşul değerlendirme ve görev yaşam döngüsü uygulama içinde yazılmıştır.

> Bu doküman **32bit Bilgisayar Hizmetleri** "Mini Süreç Motoru" staj görevi için yapıldı.

---

## İçindekiler

1. [Mimari ve Teknoloji Yığını](#mimari-ve-teknoloji-yığını)
2. [Temel Kavramlar ve Bu Projedeki Karşılıkları](#temel-kavramlar-ve-bu-projedeki-karşılıkları)
3. [Veri Modeli](#veri-modeli)
4. [Süreç Tanımı JSON Formatı](#süreç-tanımı-json-formatı)
5. [Referans Senaryo: İzin Talebi Süreci](#referans-senaryo-i̇zin-talebi-süreci)
6. [İkinci Süreç: Masraf Onayı](#i̇kinci-süreç-masraf-onayı)
7. [REST API](#rest-api)
8. [Roller, Yetkilendirme ve Görev Atama](#roller-yetkilendirme-ve-görev-atama)
9. [Hata Yönetimi ve Eşzamanlılık](#hata-yönetimi-ve-eşzamanlılık)
10. [Kurulum ve Çalıştırma](#kurulum-ve-çalıştırma)
11. [Uçtan Uca Kullanım Örneği (cURL)](#uçtan-uca-kullanım-örneği-curl)
12. [Demo İstemcisi (Frontend)](#demo-i̇stemcisi-frontend)
13. [Dokümantasyon ve Koleksiyonlar](#dokümantasyon-ve-koleksiyonlar)
14. [Kapsam Dışı Bırakılanlar](#kapsam-dışı-bırakılanlar)
15. [Gerçekleştirilen Bonus Hedefler](#gerçekleştirilen-bonus-hedefler)
16. [Tasarım Kararları ve Gerçek Motorlarla Karşılaştırma](#tasarım-kararları-ve-gerçek-motorlarla-karşılaştırma)

---

## Mimari ve Teknoloji Yığını

| Katman | Teknoloji |
|---|---|
| Backend | Java 21, Spring Boot (Web MVC, Data JPA, Validation) |
| Veritabanı | PostgreSQL (JSONB destekli) |
| ORM | Hibernate / Spring Data JPA |
| Koşul motoru | Spring Expression Language (SpEL) |
| API dokümantasyonu | springdoc-openapi (Swagger UI) |
| Yardımcı kütüphaneler | Lombok, dotenv-java, org.json |
| Frontend | React 19, Vite |

Backend, tek bir Spring Boot uygulaması (`EngineApplication`) olarak çalışır ve şu paketlere ayrılır:

- `model` — JPA entity'leri (`ProcessDefinition`, `ProcessInstance`, `Task`, `ExecutionHistory`, `AppUser`, `Role`, `Department`)
- `repository` — Spring Data JPA repository arayüzleri
- `service` — `WorkflowEngineService`: motorun çekirdeği, tüm ilerletme/karar mantığı burada
- `controller` — REST uçları (`DefinitionController`, `InstanceController`, `TaskController`, `AuthController`)
- `dto` — istek/yanıt gövdeleri ve doğrulama (`@NotBlank`, `@NotNull`)
- `exception` — özel exception sınıfları + `@RestControllerAdvice` ile merkezi hata yönetimi
- `config` — `RestTemplate` bean'i ve demo kullanıcılarını oluşturan `DataSeeder`

Motor; bir sürecin tanımını (`nodes` JSON'ı) hard-code etmeden, tamamen veri odaklı (data-driven) şekilde yorumlar. `WorkflowEngineService.moveNext()` metodu, süreç örneğinin o anki düğümünün `type` alanına bakarak (`START`, `USER_TASK`, `EXCLUSIVE_GATEWAY`, `SERVICE_TASK`, `END`) ne yapılacağına karar verir; bu sayede motora yeni bir süreç tanımı yüklendiğinde kod değişikliği gerekmez.

---

## Temel Kavramlar ve Bu Projedeki Karşılıkları

| Kavram | Bu projedeki karşılığı |
|---|---|
| Süreç Tanımı | `ProcessDefinition` entity'si; `processKey` + `version` ile tekil. JSON `nodes` alanı JSONB kolonda saklanır. |
| Süreç Örneği | `ProcessInstance`; her `POST /instances/{key}/start` çağrısında oluşur, kendi `variables` (JSONB) ve `currentNodeId` durumunu taşır. |
| Kullanıcı Görevi | `Task` entity'si; `USER_TASK` düğümüne girildiğinde otomatik oluşturulur, role veya kullanıcıya atanır (claim/unclaim), `POST /tasks/{id}/complete` ile kapanır. |
| Servis Görevi | `SERVICE_TASK` düğümü; `LOG_SIMULATION` (konsola log) veya `WEBHOOK_CALLBACK` (dış URL'e HTTP POST) aksiyonlarından birini otomatik yürütür. |
| Koşullu Dallanma | `EXCLUSIVE_GATEWAY` düğümü; `transitions` listesindeki SpEL koşulları sırayla değerlendirilir, ilk `true` dönen dal seçilir. |
| Süreç Değişkenleri | `ProcessInstance.variables` (JSONB `Map<String, Object>`); süreç başlatılırken ve her görev tamamlandığında `putAll` ile güncellenir. |
| Tarihçe / Audit | `ExecutionHistory`; her düğüme giriş/çıkış, kim tarafından hangi kararla geçildiği (`transitionResult`) kayıt altına alınır, tamamlanan/sonlandırılan süreçler için de korunur. |

---

## Veri Modeli

```
app_users
├─ id (uuid, PK)
├─ username (unique)
├─ password            -- demo amaçlı düz metin, bkz. "Tasarım Kararları"
├─ email
├─ role                 (EMPLOYEE | MANAGER | HR | CFO | ADMIN)
└─ department           (A | B | C, opsiyonel)

process_definitions
├─ id (uuid, PK)
├─ process_key
├─ process_name
├─ version               -- aynı process_key + artan versiyon
├─ is_active             -- her process_key için sadece en güncel versiyon true
├─ start_node
├─ nodes         (jsonb) -- süreç grafiği (state machine tanımı)
├─ form_schema   (jsonb) -- başlangıç formunun alan tanımları
├─ created_by, created_at, updated_at
└─ UNIQUE (process_key, version)

process_instances
├─ id (uuid, PK)
├─ definition_id (FK -> process_definitions)
├─ status                (ACTIVE | SUSPENDED | COMPLETED | TERMINATED)
├─ current_node_id
├─ variables     (jsonb)
├─ started_by, started_at
├─ termination_reason
└─ version (optimistic locking, @Version)

tasks
├─ id (uuid, PK)
├─ instance_id (FK -> process_instances)
├─ node_id, task_name, task_subject, task_type
├─ assignee_role         -- örn. "MANAGER:A" veya "HR"
├─ assignee_user         -- claim edilene kadar NULL
├─ started_at, ended_at, completed_by
├─ suspended             -- örnek askıya alındığında true
└─ version (optimistic locking, @Version)

execution_history
├─ id (bigint, PK)
├─ instance_id (FK -> process_instances)
├─ node_id, node_type
├─ entered_at, exited_at
└─ transition_result     -- örn. "APPROVED_BY_mgr_a", "GATEWAY_ROUTED: ..."
```

**Tasarım sorularının şemadaki karşılıkları:**

- **Tanım / örnek ayrımı:** `process_definitions` ve `process_instances` ayrı tablolardır; örnek, tanımı `definition_id` ile referanslar — tanımın hangi versiyonundan başlatıldığı örnek üzerinde sabitlenir.
- **Versiyon güncellendiğinde çalışan örnekler ne olur?** Yeni versiyon deploy edildiğinde yalnızca eski `ProcessDefinition` kaydının `is_active` alanı `false` yapılır; zaten başlamış `ProcessInstance` kayıtları kendi `definition_id`'lerini korur ve eski versiyonla yürümeye devam eder (**versiyon izolasyonu**).
- **Hangi adımda olduğu tek sorguyla bulunabiliyor mu?** Evet — `process_instances.current_node_id` doğrudan güncel adımı tutar; ek join gerekmez.
- **Görev ataması:** `assignee_role` (rol bazlı havuz, örn. `HR`) ve `assignee_user` (kişiye özel, `claim` sonrası) iki ayrı kolonla modellenmiştir; bu sayede hem "havuzdan görev al" hem "bana atanmış görevler" sorguları desteklenir.
- **Değişkenler nasıl saklanıyor?** Tipli kolonlar yerine PostgreSQL `jsonb` kolon tercih edilmiştir. Artı: her süreç tanımı kendi değişken setini getirebilir, şema migration gerekmez, SpEL ile doğrudan `variables.gunSayisi` gibi erişilebilir. Eksi: değişken bazlı SQL sorgulama/indeksleme (örn. "tutarı 1000'den büyük tüm örnekleri getir") tipli kolonlara göre daha zahmetlidir; gerekirse GIN index veya seçili alanlar için ayrı kolon eklenebilir.
- **Tarihçe korunuyor mu?** Evet — `execution_history` kayıtları hiçbir zaman silinmez; süreç `TERMINATED` olduğunda bile açık kalan kayıtlar `exited_at` + `"TERMINATED: <sebep>"` ile kapatılır, veri kalıcıdır.
- **Eşzamanlılık:** `ProcessInstance` ve `Task` üzerinde `@Version` alanı ile **optimistic locking** uygulanmıştır. İki kullanıcı aynı görevi aynı anda tamamlamaya çalışırsa ikinci `saveAndFlush` çağrısı `OptimisticLockingFailureException` fırlatır, bu da `409 CONFLICT` + `CONCURRENCY_CONFLICT` hatası olarak istemciye döner.

---

## Süreç Tanımı JSON Formatı

Bir süreç tanımı; `processKey`, `processName`, `startNode`, opsiyonel `formSchema` ve zorunlu `nodes` haritasından oluşur. `nodes` içindeki her anahtar bir düğüm kimliğidir; `type` alanı motorun o düğümde ne yapacağını belirler:

| `type` | Zorunlu alanlar | Davranış |
|---|---|---|
| `START` | `nextNode` | Süreç başlar başlamaz otomatik olarak bir sonraki düğüme geçilir. |
| `USER_TASK` | `name`, `assigneeRoleTemplate` **veya** `defaultAssigneeRole`, `transitions` | Bir `Task` kaydı oluşturulur ve ilgili role/kullanıcıya düşer; `POST /tasks/{id}/complete` çağrısı gelene kadar süreç bu düğümde bekler. |
| `EXCLUSIVE_GATEWAY` | `transitions` | Süreç değişkenlerine göre SpEL koşulları sırayla değerlendirilir, ilk sağlanan dal seçilir. |
| `SERVICE_TASK` | `action` (`LOG_SIMULATION` \| `WEBHOOK_CALLBACK`), `message`, opsiyonel `webhookUrl`, `nextNode` | Motor tarafından otomatik yürütülür, insan müdahalesi gerekmez. |
| `END` | — | Süreç örneği `COMPLETED` durumuna geçer. |

`transitions` listesindeki her eleman `{ "condition": "<SpEL ifadesi>", "nextNode": "<düğüm id>" }` şeklindedir. Koşul içinde `variables.<alanAdı>` söz dizimiyle süreç değişkenlerine erişilir (örn. `variables.gunSayisi > 5`).

`assigneeRoleTemplate` alanı, `{degisken}` placeholder'larını süreç değişkenleriyle değiştirerek dinamik rol ataması yapar — örn. `"MANAGER:{department}"` ifadesi, çalışanın departmanına göre otomatik olarak `MANAGER:A`, `MANAGER:B` gibi bir role dönüşür.

`formSchema`, demo istemcisinin başlangıç formunu dinamik olarak (kod değişikliği olmadan) çizebilmesi için alan tipi/etiket/zorunluluk bilgisini taşır; motorun çalışma mantığını etkilemez, salt UI amaçlıdır.

---

## Referans Senaryo: İzin Talebi Süreci

`docs/processes/izin-talebi.json` dosyasında tanımlıdır ve aşağıdaki akışı uygular:

```
START
  └─▶ Yönetici Onayı (USER_TASK, rol: MANAGER:{department})
        ├─ reddedildi ──▶ Log (Red) ──▶ END
        └─ onaylandı ──▶ Gün Sayısı Kontrolü (EXCLUSIVE_GATEWAY)
                            ├─ gunSayisi > 5 ──▶ İK Onayı (USER_TASK, rol: HR)
                            │                        ├─ reddedildi ──▶ Log (Red) ──▶ END
                            │                        └─ onaylandı  ──▶ Log (Onay) ──▶ END
                            └─ gunSayisi <= 5 ──▶ Log (Onay) ──▶ END
```

Süreç değişkenleri: `gunSayisi` (sayı), `izinturu` (Yıllık / Mazeret), `aciklama` (metin). Log adımları `SERVICE_TASK` olarak webhook simülasyonuyla dış sisteme bildirim gönderir.


---

## İkinci Süreç: Masraf Onayı

Motorun **genelliğini** kanıtlamak amacıyla `docs/processes/masraf-onayi.json` ile ikinci, tamamen farklı bir süreç tanımı sağlanmıştır — herhangi bir kod değişikliği olmadan aynı motora deploy edilip çalıştırılabilir:

```
START
  └─▶ Departman Müdürü Onayı (USER_TASK, rol: MANAGER:{department})
        ├─ reddedildi ──▶ Log (Red) ──▶ END
        └─ onaylandı ──▶ Tutar Kontrolü (EXCLUSIVE_GATEWAY)
                            ├─ tutar > 10000 ──▶ CFO Onayı (USER_TASK, rol: CFO)
                            │                       ├─ reddedildi ──▶ Log (Red) ──▶ END
                            │                       └─ onaylandı  ──▶ Log (Onay) ──▶ END
                            └─ tutar <= 10000 ──▶ Log (Onay) ──▶ END
```

Süreç değişkenleri: `tutar` (sayı), `kategori` (Yol / Yemek / Malzeme), `aciklama` (metin).

---

## REST API

Uygulama varsayılan olarak `http://localhost:8080` üzerinde çalışır. Tam Swagger/OpenAPI tanımı için bkz. [Dokümantasyon ve Koleksiyonlar](#dokümantasyon-ve-koleksiyonlar).

### Kimlik Doğrulama

| Metot | Endpoint | Açıklama |
|---|---|---|
| `POST` | `/api/auth/login` | `{ "username", "password" }` ile giriş yapar, kullanıcı bilgisi + rol + departman döner. Demo amaçlı basit doğrulama; JWT/Spring Security kullanılmaz. |

### Süreç Tanımları

| Metot | Endpoint | Açıklama |
|---|---|---|
| `POST` | `/definitions` | Yeni süreç tanımı yükler (deploy). Aynı `processKey` ile tekrar gönderilirse otomatik olarak bir üst versiyon oluşturur ve önceki versiyonu pasife çeker. `X-User-Id` header'ı ile deploy eden kullanıcı loglanır. |
| `GET` | `/definitions` | Yüklü tüm süreç tanımlarını (tüm versiyonlarıyla) listeler. |

### Süreç Örnekleri

| Metot | Endpoint | Açıklama |
|---|---|---|
| `POST` | `/instances/{key}/start` | İlgili `processKey`'in **aktif** versiyonundan yeni bir örnek başlatır; `variables` ve `startedBy` gövdede gönderilir. |
| `GET` | `/instances` | Tüm süreç örneklerini listeler. |
| `GET` | `/instances/{id}` | Örneğin güncel durumunu ve aktif adımını döner. |
| `GET` | `/instances/{id}/variables` | Örneğe ait süreç değişkenlerini döner. |
| `GET` | `/instances/{id}/history` | Örneğin adım adım tarihçesini (kim, ne zaman, hangi kararla) döner. |
| `PUT` | `/instances/{id}/suspend` | Aktif örneği askıya alır; açık görevler `suspended=true` olur, tamamlanamaz hale gelir. |
| `PUT` | `/instances/{id}/resume` | Askıdaki örneği tekrar `ACTIVE` yapar. |
| `DELETE` | `/instances/{id}` | Süreci zorla `TERMINATED` durumuna sonlandırır (`reason` query param ile). |

### Görevler

| Metot | Endpoint | Açıklama |
|---|---|---|
| `GET` | `/tasks?assignee={rol}` | Belirtilen role atanmış, henüz kimse tarafından üstlenilmemiş bekleyen görevleri listeler. `X-User-Id` verilirse, o kullanıcının **üstlendiği** görevler listelenir. |
| `POST` | `/tasks/{id}/claim` | Havuzdaki bir görevi kendi üzerine alır (`X-User-Id` header zorunlu). |
| `POST` | `/tasks/{id}/unclaim` | Daha önce üstlenilen bir görevi tekrar havuza bırakır. |
| `POST` | `/tasks/{id}/complete` | Görevi tamamlar; `completedBy` ve karar değişkenlerini (`variables`, örn. `{ "approved": true }`) içeren gövde ile motoru bir sonraki adıma ilerletir. |

Tüm hata yanıtları ortak bir gövdeyle döner:

```json
{
  "errorCode": "RESOURCE_NOT_FOUND | INVALID_TASK_STATE | INVALID_INPUT_FORMAT | CONCURRENCY_CONFLICT",
  "message": "İnsan tarafından okunabilir açıklama",
  "timestamp": "2026-07-30T12:00:00"
}
```

---

## Roller, Yetkilendirme ve Görev Atama

Uygulama basit bir kullanıcı kimliği modeliyle çalışır (kapsam dışı bırakılan Spring Security/JWT yerine). `AppUser` beş rolden birine sahiptir: `EMPLOYEE`, `MANAGER`, `HR`, `CFO`, `ADMIN`; `MANAGER` ve `EMPLOYEE` ayrıca bir `Department` (A/B/C) ile ilişkilidir.

Uygulama ilk ayağa kalktığında `DataSeeder`, aşağıdaki demo kullanıcılarını otomatik oluşturur (hepsinin şifresi `123456`):

| Kullanıcı | Rol | Departman |
|---|---|---|
| `emp_a` / `emp_b` / `emp_c` | EMPLOYEE | A / B / C |
| `mgr_a` / `mgr_b` / `mgr_c` | MANAGER | A / B / C |
| `hr1`, `hr2` | HR | — |
| `cfo1` | CFO | — |
| `admin1` | ADMIN | — |

Görev ataması `assigneeRoleTemplate` (örn. `MANAGER:{department}`) veya `defaultAssigneeRole` (örn. `HR`, `CFO`) ile role bağlanır; görev, `claim` edilene kadar rol havuzundadır, herhangi bir üye üstlenebilir. Bir görevi yalnızca onu üstlenen kullanıcı (`assigneeUser`) tamamlayabilir.

---

## Hata Yönetimi ve Eşzamanlılık

- **Geçersiz geçiş / bulunamayan kayıt** → `404 RESOURCE_NOT_FOUND`
- **Zaten tamamlanmış görevi tekrar tamamlama, atanmamış kullanıcı tarafından tamamlama, askıdaki görevi/süreci işlemeye çalışma** → `409 INVALID_TASK_STATE`
- **Eksik/geçersiz istek gövdesi (bean validation)** → `400 INVALID_INPUT_FORMAT`
- **Aynı görevin iki kullanıcı tarafından eşzamanlı tamamlanmaya çalışılması** → `409 CONCURRENCY_CONFLICT` (JPA `@Version` optimistic locking ile yakalanır; ikinci isteği yapan kullanıcıya görev listesini yenileyip tekrar denemesi söylenir)
- Gateway üzerinde hiçbir koşulun sağlanmadığı (tasarım hatası) durumlar da anlamlı bir hata mesajıyla yakalanır.

---

## Kurulum ve Çalıştırma

### Gereksinimler

- Java 21+ ve Maven
- PostgreSQL (17 önerilir)
- Node.js 18+ (frontend için)

### 1. Veritabanı

```bash
createdb workflow_engine
```

### 2. Backend — ortam değişkenleri

Proje köküne bir `.env` dosyası oluşturun (uygulama açılışta `dotenv-java` ile otomatik yükler):

```env
DB_URL=jdbc:postgresql://localhost:5432/workflow_engine
DB_USERNAME=postgres
DB_PASSWORD=sizin_sifreniz
```

### 3. Backend'i çalıştırma

```bash
mvn spring-boot:run
```

Uygulama `http://localhost:8080` adresinde ayağa kalkar; `spring.jpa.hibernate.ddl-auto=update` ayarı sayesinde tablolar otomatik oluşturulur ve `DataSeeder` demo kullanıcılarını ekler. Swagger UI: `http://localhost:8080/swagger-ui.html`.

### 4. Frontend'i çalıştırma

```bash
cd frontend
npm install
npm run dev
```

Vite geliştirme sunucusu varsayılan olarak `http://localhost:5173` üzerinde açılır ve backend'e `http://localhost:8080` üzerinden istek atar.

### 5. Örnek süreçleri yükleme

`docs/processes/izin-talebi.json` ve `docs/processes/masraf-onayi.json` dosyalarını `POST /definitions` ucuna göndererek (veya frontend'deki "Süreç Tanımları" ekranından `ADMIN` kullanıcısıyla) motora deploy edebilirsiniz.

---

## Uçtan Uca Kullanım Örneği (cURL)

```bash
# 1) İzin talebi sürecini deploy et
curl -X POST http://localhost:8080/definitions \
  -H "Content-Type: application/json" \
  -H "X-User-Id: admin1" \
  -d @docs/processes/izin-talebi.json

# 2) emp_a olarak yeni bir izin talebi başlat
curl -X POST http://localhost:8080/instances/izin-talebi/start \
  -H "Content-Type: application/json" \
  -d '{
        "startedBy": "emp_a",
        "variables": { "gunSayisi": 8, "izinturu": "Yıllık", "aciklama": "Yaz tatili" }
      }'

# 3) mgr_a olarak bekleyen yönetici onay görevlerini listele
curl "http://localhost:8080/tasks?assignee=MANAGER:A"

# 4) Görevi üstlen
curl -X POST http://localhost:8080/tasks/{taskId}/claim -H "X-User-Id: mgr_a"

# 5) Onayla -> gunSayisi=8 > 5 olduğu için süreç otomatik olarak İK onayına düşer
curl -X POST http://localhost:8080/tasks/{taskId}/complete \
  -H "Content-Type: application/json" \
  -d '{ "completedBy": "mgr_a", "variables": { "approved": true } }'

# 6) Süreç örneğinin tarihçesini incele
curl http://localhost:8080/instances/{instanceId}/history
```

---

## Demo İstemcisi (Frontend)

React tabanlı istemci, motorun API'lerini gerçek bir kullanıcı deneyimiyle sergiler. Rol bazlı sayfa yönlendirmesi (`Sidebar`) mevcuttur:

- **EMPLOYEE / MANAGER** → *Süreç Başlat* (dinamik form, `formSchema`'dan üretilir) ve *Kendi Süreçlerim*
- **MANAGER / CFO** → *Onay Bekleyen İşler* (görev havuzu, claim/complete)
- **HR** → *İK Havuzu*
- **ADMIN** → *Süreç Tanımları* (deploy & versiyonlama) ve *Tüm Süreçler* (durum & tarihçe izleme)

Oturum bilgisi tarayıcı `localStorage`'ında saklanır; backend tarafında oturum/token mekanizması yoktur (bkz. kapsam dışı bırakılanlar).

---

## Dokümantasyon ve Koleksiyonlar

- **OpenAPI / Swagger:** çalışan uygulama üzerinden `http://localhost:8080/swagger-ui.html`; statik JSON kopyası `docs/api/openapi.json`.
- **Postman koleksiyonu:** `docs/api/postman_collection.json`.
- **Örnek süreç tanımları:** `docs/processes/izin-talebi.json`, `docs/processes/masraf-onayi.json`.
- **Veritabanı dump'ı:** `docs/db/dump.sql`.

---

## Kapsam Dışı Bırakılanlar

Görev dokümanında da belirtildiği gibi aşağıdakiler bilinçli olarak bu projenin kapsamı dışında bırakılmıştır:

- BPMN 2.0 XML desteği (özel JSON format kullanılmıştır)
- Timer/zamanlayıcı olaylar (eskalasyon dahil)
- Alt süreçler (sub-process)
- Gerçek kullanıcı yönetimi/yetkilendirme (Spring Security, JWT, şifre hash'leme) — yalnızca basit bir kullanıcı adı/rol modeli vardır
- Görsel süreç tasarım editörü

## Gerçekleştirilen Bonus Hedefler

Asgari kapsama ek olarak aşağıdaki bonus hedefler de uygulanmıştır:

- ✅ Süreç örneğini **iptal etme** (`DELETE /instances/{id}`, `TERMINATED` durumu) ve **askıya alma / devam ettirme** (`PUT /instances/{id}/suspend` ve `/resume`) API'leri
- ✅ **Optimistic locking** ile eşzamanlı görev tamamlama koruması (`@Version` + `409 CONCURRENCY_CONFLICT`)

## Tasarım Kararları ve Gerçek Motorlarla Karşılaştırma

- **Koşul dili olarak SpEL:** Kendi mini bir ifade dili yazmak yerine Spring'in hazır SpEL altyapısı `variables.` erişimiyle kullanılmıştır; bu, Camunda'nın FEEL/JUEL kullanmasına benzer bir yaklaşımdır — koşullar veri olarak saklanır, motor koduna gömülmez.
- **JSONB ile şemasız değişkenler:** Gerçek motorlar (Camunda gibi) genellikle tipli/serileştirilmiş değişken depoları kullanır; burada basitlik için PostgreSQL JSONB tercih edilmiştir (bkz. [Veri Modeli](#veri-modeli) bölümündeki artı/eksi tartışması).
- **Versiyonlama stratejisi:** Yeni versiyon deploy edildiğinde eski tanım silinmez, yalnızca pasife çekilir — çalışan örnekler etkilenmez. Bu, gerçek BPM motorlarındaki "process definition versioning" davranışına paralel çalışır.
- **Demo kimlik doğrulama:** Üretim ortamı için yeterli değildir (şifreler düz metin, oturum yönetimi yok); amaç, motorun API yüzeyini ve rol tabanlı görev dağıtımını göstermektir.
