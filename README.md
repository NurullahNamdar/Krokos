# KROKOS (Κρόκος)

*Santorini & Aegean Modern Kitchen*

Akrotiri'deki "Safran Toplayıcıları" fresklerinden ilham alan, Türkiye'de konumlanan çağdaş Yunan & Ege restoranı için web uygulaması: çok dilli menü, masa rezervasyonu, gel-al / paket sipariş ve personel paneli.

## Durum

| Faz | Kapsam | Durum |
| --- | --- | --- |
| 0 | Monorepo kuralları: strict TypeScript, ESLint, Prettier | ✅ |
| 1 | pnpm workspace, `@krokos/shared`, Docker Compose, Nginx, `.env.example` | ✅ |
| 2 | API: Prisma şeması + migration + seed, katmanlı mimari, JWT auth, Redis degradasyonu, OpenAPI | Kod hazır · tam doğrulama ağ gerektirir |
| 3 | Web: tema (açık/koyu, FOUC'suz), fontlar, `tr`/`en`/`el` sözlükleri, sepet, tüm misafir + personel sayfaları | Kod hazır · `vite build` ağ gerektirir |
| 4 | Otomatik testler (Vitest + Supertest + Testing Library), GitHub Actions CI, VPS ve ücretsiz bulut yayın rehberi | Kod hazır · ilk CI koşusu ağ gerektirir |

## Gereksinimler

- **Node.js 22.12+** (`.nvmrc`)
- **pnpm 10**: `corepack enable` (Node ile gelir) ya da `npm install -g pnpm@10.28.0`
- **Docker + Docker Compose 2.24+**: yalnızca PostgreSQL/Redis veya tam yığın için

## Kurulum

```bash
pnpm install                        # ilk kurulum pnpm-lock.yaml üretir — commit edin
pnpm format                         # Tailwind sınıf sırası dahil; ilk commit'ten önce bir kez
cp .env.example .env                # Windows PowerShell: Copy-Item .env.example .env
pnpm infra:up                       # PostgreSQL 16 + Redis 7 (yalnızca 127.0.0.1)
pnpm --filter @krokos/shared build  # paylaşılan paketi derler
pnpm db:generate                    # Prisma Client
pnpm db:deploy                      # migration'ları uygular
pnpm db:seed                        # 3 dilli menü + ilk yönetici (ADMIN_SEED_*)
pnpm dev                            # API: http://localhost:4000 · Docs: /api/docs
pnpm verify                         # format, lint, typecheck, test, build
```

Dockerfile'lar ve CI `--frozen-lockfile` kullanır; bu yüzden `pnpm-lock.yaml` depoda bulunmalıdır.

## Proje yapısı

```text
.
├── apps/
│   ├── api/                 # Express 5 + Prisma + Zod + Pino (Faz 2)
│   └── web/                 # Vite + React 19 + Tailwind v4 + TanStack Query + i18next (Faz 3)
├── packages/
│   └── shared/              # Zod şemaları, DTO'lar, enum'lar ve saf iş kuralları
├── .github/workflows/ci.yml # lint, typecheck, testler, build, Docker duman testi
├── deploy/caddy/            # HTTPS katmanı: Caddyfile + Nginx real-ip ayarı
├── nginx/default.conf       # SPA + /api reverse proxy, Gzip/Brotli, güvenlik başlıkları
├── docker-compose.yml       # postgres, redis, migrate, api, web
├── docker-compose.caddy.yml # VPS üretim katmanı: Caddy ile otomatik HTTPS
├── render.yaml              # Render Blueprint (ücretsiz API)
├── pnpm-workspace.yaml      # workspace + ortak sürüm kataloğu
└── tsconfig.base.json       # tüm paketlerin miras aldığı strict ayarlar
```

## Komutlar

| Komut | Açıklama |
| --- | --- |
| `pnpm dev` | API (`:4000`) ve web'i (`:5173`, `/api` → API proxy) birlikte başlatır |
| `pnpm build` | Tüm paketleri bağımlılık sırasıyla derler |
| `pnpm typecheck` | Her pakette `tsc` |
| `pnpm test` | Birim + bileşen testleri (DB gerektirmez) |
| `pnpm test:integration` | API ↔ gerçek PostgreSQL + Redis (Supertest) |
| `pnpm lint` / `pnpm format:check` | ESLint (type-aware) / Prettier |
| `pnpm verify` | Yukarıdakilerin hepsi; birleştirmeden önce çalıştırın |
| `pnpm infra:up` / `pnpm infra:down` | Yalnızca PostgreSQL + Redis |
| `pnpm docker:up` / `pnpm docker:down` | Tam yığın (http://localhost:8080) |

## `@krokos/shared` kuralları

- **Para birimi kuruş cinsinden tam sayıdır.** `125050` = 1.250,50 ₺. Kayan nokta yalnızca `formatMoney` içinde, gösterim için kullanılır. `multiplyMoney` / `sumMoney` taşmada hata fırlatır.
- **İstemciden fiyat kabul edilmez.** Sipariş şemaları yalnızca ürün kimliği, adet ve not taşır. Tüm nesneler `strictObject` olduğundan `price`, `total`, `status` gibi bir alan gönderen istek 400 alır. Tutarları API, veritabanındaki fiyatlarla `calculateOrderTotals` üzerinden hesaplar.
- **Enum'lar** `as const` nesnesi, aynı adlı tip ve Zod şeması üçlüsüdür (`OrderStatus`, `ReservationStatus`, `FulfillmentType`, `SeatingArea`, `Locale`…). Değerler Prisma enum'larıyla birebir aynıdır.
- **Doğrulama mesajları i18n anahtarıdır** (`validation.invalidPhone`). API bunları olduğu gibi döner, web arayüzü TR / EN / EL olarak çevirir.
- **Zaman kuralları saf fonksiyonlardır.** Açılış saatleri, rezervasyon aralıkları ve sipariş kesim saati `Europe/Istanbul` saatine göre hesaplanır. "Şimdi" dışarıdan verilir, bu yüzden sonuç sunucunun saat dilimine bağlı değildir. Testler beş farklı saat diliminde geçer.
- **Durum geçişleri bir durum makinesidir** (`canTransitionOrder`, `canTransitionReservation`). Gel-al siparişi `READY → COMPLETED`, paket sipariş `READY → OUT_FOR_DELIVERY → COMPLETED` yolunu izler.
- **Kaynak koşulu:** paketin `exports` alanındaki `@krokos/source` koşulu sayesinde TypeScript, Vite ve tsx geliştirmede doğrudan `src/` dosyalarını okur. Node ise üretimde derlenmiş `dist/` klasörünü kullanır.

Açılış saatleri, rezervasyon kuralları ve teslimat ücretleri `packages/shared/src/constants.ts` dosyasında tanımlıdır.

## API (`apps/api`)

```text
routes ──▶ controllers ──▶ services ──▶ repositories ──▶ PostgreSQL (Prisma)
   │            │              │
   │            │              └── domain/ arayüzleri (Prisma ve Express'ten bağımsız)
   │            └── middlewares/validate: girdiler @krokos/shared Zod şemalarıyla ayrıştırılır
   └── middlewares: request id + Pino · Helmet · CORS · rate limit · JSON zorunluluğu · auth · hata zarfı
```

Servisler yalnızca `src/domain/types.ts` içindeki arayüzlere bağımlıdır. Bu sayede iş kuralları veritabanı olmadan, bellek içi sahte repository'lerle test edilir (`test/unit`). Prisma'ya özgü her şey `src/repositories` altında kalır.

### Uç noktalar

Tam liste ve şemalar: **`/api/docs`** (Swagger UI) ve **`/api/docs/openapi.json`** (OpenAPI 3.1). Belge, istekleri doğrulayan Zod şemalarının kendisinden üretilir; kodla senkron kalır.

| Alan | Uç noktalar |
| --- | --- |
| Sistem | `GET /api/v1/health` |
| Menü | `GET /api/v1/menu?locale=tr\|en\|el` (Redis önbellekli, `X-Cache: HIT\|MISS`) |
| Rezervasyon | `GET …/reservations/availability` · `POST …/reservations` · `POST …/reservations/lookup` · `POST …/reservations/cancel` |
| Sipariş | `POST …/orders/quote` · `POST …/orders` (`Idempotency-Key` zorunlu) · `POST …/orders/lookup` |
| Kimlik | `POST …/auth/login` · `POST …/auth/refresh` · `POST …/auth/logout` · `GET …/auth/me` · `POST …/auth/change-password` |
| Yönetim | `…/admin/menu/*` · `…/admin/reservations/*` · `…/admin/orders/*` · `…/admin/staff` (rol bazlı: `STAFF` / `ADMIN`) |

### Güvenlik

- **Fiyatlar yalnızca sunucuda hesaplanır.** Sipariş isteği fiyat alanı taşıyamaz (strict şema → 400). Tutarlar veritabanındaki `price_minor` üzerinden hesaplanır, sipariş satırına dondurulur ve CHECK kısıtlarıyla (`total = subtotal + delivery_fee`, `line_total = unit × qty`) korunur.
- **Kimlik doğrulama:** 15 dakikalık HS256 JWT erişim belirteci yanıt gövdesinde döner; web uygulaması onu yalnızca bellekte tutar. Yenileme belirteci 256 bit rastgele bir değerdir ve yalnızca `httpOnly; SameSite=Strict; Path=/api/v1/auth` çerezinde taşınır. Veritabanında yalnızca SHA-256 özeti saklanır. Her yenilemede belirteç döner (rotasyon); eskimiş bir belirteç tekrar kullanılırsa o oturumun tüm belirteçleri iptal edilir. Çerezli uç noktalar yabancı `Origin`'leri reddeder. Parolalar Argon2id ile saklanır; bilinmeyen e-posta ile yanlış parola aynı sürede ve aynı mesajla yanıtlanır.
- **Rate limit:** genel (300/dk) ile giriş, rezervasyon, sipariş ve sorgu uç noktaları için ayrı sınırlar uygulanır. Sayaçlar Redis'te paylaşılır.
- **Başlıklar:** JSON için `default-src 'none'` CSP, Swagger UI için yalnızca `'self'`. HSTS, `nosniff` ve CORP Helmet ile eklenir. Tüm yanıtlarda `X-Request-Id` bulunur. Loglarda parola, belirteç, e-posta ve telefon maskelenir (KVKK).
- **Rezervasyon kapasitesi:** kapasite kontrolü ve kayıt, tarih başına bir PostgreSQL advisory lock altında yapılır. Eşzamanlı istekler aynı son masayı alamaz.

### Redis graceful degradation

Redis hızlandırıcıdır, bağımlılık değildir. Yapılandırılmamış (`REDIS_URL` boş), bağlantısı kopmuş ya da yavaş olduğunda:

| Özellik | Redis varken | Redis yokken |
| --- | --- | --- |
| Menü | Redis'ten (5 dk TTL) | Doğrudan PostgreSQL'den; istek beklemez |
| Rate limit | Tüm API örnekleri arasında ortak sayaç | Örnek başına bellek içi sayaç (koruma sürer) |
| Önbellek temizleme | Anında | Bekletilir, Redis dönünce yeniden oynatılır |
| `/api/v1/health` | `200 ok` | `200 degraded` (PostgreSQL yoksa `503`) |

Her Redis komutu 150 ms zaman aşımıyla çalışır. Art arda 5 hatadan sonra devre kesici 30 saniyeliğine açılır. Bağlantı kopukken komutlar kuyruğa alınmaz, istek hemen yedek yola geçer. Kesinti ve toparlanma loglara birer kez yazılır.

### Faz 2 doğrulaması

```bash
pnpm --filter @krokos/api typecheck                 # tsc --noEmit
pnpm --filter @krokos/api test                      # birim testleri (DB gerektirmez)
pnpm db:deploy && pnpm db:seed                      # migration + seed
pnpm dev                                            # ayrı terminalde
curl -s localhost:4000/api/v1/health                # {"data":{"status":"ok",…}}
curl -sI localhost:4000/api/docs                    # 200, text/html
# Uçtan uca: ayrı bir *test* veritabanıyla (her testte silinir)
DATABASE_URL=postgresql://krokos:…@localhost:5432/krokos_test pnpm db:deploy
DATABASE_URL=postgresql://krokos:…@localhost:5432/krokos_test REDIS_URL=redis://:…@localhost:6379/1 pnpm test:integration
```

## Web (`apps/web`)

| Yol | Sayfa |
| --- | --- |
| `/` | Hikâye, imza tabaklar, açılış saatleri |
| `/menu` | Kategori gezintisi, diyet filtreleri, sepete ekleme |
| `/reservation` | Tarih + kişi → müsait saatler → iletişim → onay |
| `/reservation/manage` | Kod + e-posta ile rezervasyonu görme / iptal |
| `/cart` | Satır notları, gel-al / paket, sunucu teklifi, ödeme formu |
| `/order/track?code=KO-…` | Sipariş durumu |
| `/visit`, `/privacy` | Adres ve saatler, KVKK aydınlatma metni |
| `/admin/login` | Personel girişi |
| `/admin` · `/orders` · `/reservations` · `/menu` · `/staff` | Panel, durum akışları, 3 dilli menü düzenleme, personel (yalnızca ADMIN) |

- **Tema:** Renkler `src/styles/index.css` içinde CSS değişkenleri olarak tanımlı (`@theme inline`). Koyu tema `[data-theme=dark]` ile açılır. Tercih sırası kullanıcı seçimi, ardından sistem ayarıdır. `public/theme-init.js` temayı ilk boyamadan önce uygular. Bu dosya bilinçli olarak harici: CSP satır içi betiklere izin vermiyor.
- **Fontlar:** EB Garamond (başlıklar) ve Manrope (metin) `@fontsource` ile kendi sunucumuzdan gelir. Yalnızca `latin`, `latin-ext` ve `greek` alt kümeleri yüklenir, böylece Türkçe ve Yunanca karakterler eksiksiz görünür.
- **Dil:** Referans sözlük `tr.ts`. `en.ts` ve `el.ts` aynı tipe uymak zorunda: eksik ya da fazla bir anahtar derleme hatası verir. Bir test de anahtar ve `{{yer tutucu}}` eşliğini ayrıca denetler. Sunucudan gelen doğrulama mesajları da birer çeviri anahtarıdır.
- **Sepet:** Sepet `localStorage`'da `krokos.cart.v1` anahtarıyla, yalnızca `{ menuItemId, quantity, note }` olarak tutulur. Yüklenirken Zod ile doğrulanır ve sekmeler arasında eşitlenir. Fiyat istemcide **saklanmaz ve gönderilmez**. Tutarlar her zaman `POST /orders/quote` yanıtından gelir. Menüden kalkan tabaklar sepetten düşer.
- **Oturum:** Access token yalnızca bellekte tutulur. Sayfa yenilendiğinde oturum, httpOnly refresh çereziyle tek seferde geri yüklenir. Eşzamanlı 401'ler tek bir yenileme isteğini paylaşır. Her ödeme denemesinin kendi `Idempotency-Key`'i vardır; böylece çift tıklama ikinci bir sipariş oluşturamaz.
- **Kod bölme:** Personel ekranları ayrı parçalarda (`lazy`) yüklenir, misafirler bu kodu hiç indirmez.

### Faz 3 doğrulaması

```bash
pnpm --filter web typecheck      # tsc --noEmit
pnpm --filter web test           # sepet, para/tarih biçimleri, sözlük eşliği
pnpm --filter web build          # tsc + vite build
pnpm --filter web preview        # http://localhost:4173 (/api → :4000)
```

`src/config/site.ts` içindeki adres, telefon ve e-posta **örnek değerlerdir**. Yayından önce gerçekleriyle değiştirin.

## Testler

| Katman | Nerede | Ne doğrular |
| --- | --- | --- |
| Birim (shared) | `packages/shared/src/*.test.ts` | Fiyat hesabı (`calculateOrderTotals`: kuruş tam sayı, teslimat eşiği, minimum sipariş, negatif/aşırı değer reddi), para, takvim, durum makineleri, tüm Zod şemaları |
| Birim (API) | `apps/api/test/unit` | Sipariş/rezervasyon servisleri, Redis devre kesici + önbellek + rate limit yedekleri, auth (rotasyon, çalıntı token), ortam doğrulaması, OpenAPI |
| Entegrasyon (API) | `apps/api/test/integration` | Supertest ile gerçek uygulama + PostgreSQL + Redis. Kapsam: menü dil/filtre, fiyat manipülasyonu reddi (satır fiyatı, toplam, ücret, indirim, negatif/kesirli adet), veritabanı fiyatıyla ücretlendirme, idempotency, rezervasyon oluşturma/sorgulama/iptal ve aşırı rezervasyon kilidi, 401/403 (sahte/kurcalanmış/süresi dolmuş token, rol), Redis'siz çalışma |
| Bileşen (web) | `apps/web/test/*.test.tsx` | Testing Library + jsdom: tema döngüsü ve sistem temasını izleme, dil değişimi (`html lang`, kayıt), sepet toplamının **sunucu teklifinden** gelmesi ve isteğe fiyat konmaması |
| Birim (web) | `apps/web/test/*.test.ts` | Sepet deposu, para/tarih biçimleri, sözlük eşliği, Cloudflare proxy fonksiyonu, Nginx / Vercel / Cloudflare güvenlik başlıklarının eşliği |

Entegrasyon testleri her testten önce tabloları **boşaltır**; yalnızca adında `test` geçen bir veritabanına karşı çalışırlar:

```bash
docker compose exec postgres createdb -U krokos krokos_test
DATABASE_URL=postgresql://krokos:<parola>@localhost:5432/krokos_test pnpm --filter @krokos/api exec prisma migrate deploy
DATABASE_URL=postgresql://krokos:<parola>@localhost:5432/krokos_test \
REDIS_URL=redis://:<parola>@localhost:6379/1 pnpm test:integration
```

## CI (`.github/workflows/ci.yml`)

Her push ve pull request'te dört iş paralel çalışır:

1. **quality:** `format:check`, `lint`, `typecheck`, `pnpm test`
2. **integration:** PostgreSQL 16 ve Redis 7 servisleriyle şu adımlar:
   - migration
   - şema kayması (`prisma migrate diff --exit-code`)
   - entegrasyon testleri
   - iki kez seed (tekrar çalıştırmaya dayanıklılık)
3. **build:** `pnpm build`. Ayrıca personel ekranlarının misafir paketine girmediği denetlenir; `web-dist` artefaktı yüklenir.
4. **docker:** İki imaj rastgele parolalarla derlenip tam yığın ayağa kaldırılır, ardından duman testi koşar: sağlık, SPA, CSP, Swagger, fiyat enjeksiyonunun 400 alması, admin ucunun 401 vermesi.

Render Blueprint'i `autoDeployTrigger: checksPass` kullanır: CI kırmızıysa yayın yapılmaz.

## Yayınlama

İki senaryoda da tarayıcı yalnızca **tek bir origin** görür: `/api` isteklerini sitenin önündeki katman (Nginx, Vercel ya da Cloudflare) API'ye iletir. Bu yüzden:

- CSP `connect-src 'self'` olarak kalabilir.
- httpOnly yenileme çerezi birinci taraf (`SameSite=Strict`) kalır. Farklı bir alan adındaki API'de bu çerez üçüncü taraf çerezine dönüşür ve Safari ile Firefox onu engeller; oturum her yenilemede düşer.
- CORS gerekmez. Yine de `CORS_ORIGINS` sitenin adresine ayarlanmalıdır, çünkü yenileme ucu `Origin` başlığını bu listeyle karşılaştırır.

### 1. VPS / sunucu yayını (Docker Compose + Caddy)

Ubuntu 24.04, 1 vCPU / 1 GB RAM yeterlidir (derleme sırasında 2 GB swap önerilir).

1. **Sunucuyu hazırlayın.** Docker Engine + Compose eklentisini kurun (<https://docs.docker.com/engine/install/ubuntu/>). Güvenlik duvarında yalnızca 22, 80 ve 443 açık kalsın:
   ```bash
   sudo ufw allow OpenSSH && sudo ufw allow 80,443/tcp && sudo ufw allow 443/udp && sudo ufw enable
   ```
2. **DNS kaydı oluşturun.** `A` (ve varsa `AAAA`) kaydı sunucunun IP adresini göstermeli. Ayrıca `www` için bir kayıt açın ya da Caddyfile'daki `www` bloğunu silin.
3. **Kodu alın ve `.env` hazırlayın:**
   ```bash
   git clone <depo-adresi> krokos && cd krokos
   cp .env.example .env
   for key in POSTGRES_PASSWORD REDIS_PASSWORD; do
     sed -i "s|^$key=.*|$key=$(openssl rand -hex 24)|" .env
   done
   sed -i "s|^JWT_ACCESS_SECRET=.*|JWT_ACCESS_SECRET=$(openssl rand -hex 48)|" .env
   ```
   Ardından `.env` içinde şunları düzenleyin:
   ```dotenv
   SITE_DOMAIN=krokos.com.tr
   ACME_EMAIL=ops@krokos.com.tr
   PUBLIC_SITE_URL=https://krokos.com.tr
   COOKIE_SECURE=true
   LOG_LEVEL=info
   ADMIN_SEED_EMAIL=...            # ilk yönetici
   ADMIN_SEED_PASSWORD=...         # en az 12 karakter, güçlü
   ```
4. **Tek komutla başlatın:**
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.caddy.yml up -d --build
   ```
   Sıra şöyledir: PostgreSQL + Redis → `migrate` → API → Nginx → Caddy. Caddy ilk istekte Let's Encrypt sertifikasını alır ve yeniler; HTTP'yi HTTPS'e yönlendirir. Sertifikalar `caddy-data` biriminde tutulur, bu birimi silmeyin.
5. **Menüyü ve ilk yöneticiyi yükleyin.** Bu adım bir kez yapılır ve sunucuya Node kurmayı gerektirmez:
   ```bash
   docker run --rm --network host --env-file .env -v "$PWD":/repo -w /repo node:22-bookworm-slim \
     sh -c 'corepack enable && pnpm install --frozen-lockfile --filter "@krokos/api..." && pnpm db:generate && \
            export DATABASE_URL="postgresql://$POSTGRES_USER:$POSTGRES_PASSWORD@127.0.0.1:5432/$POSTGRES_DB" && \
            DIRECT_URL="$DATABASE_URL" pnpm db:seed'
   ```
6. **Kontrol edin:**
   ```bash
   curl -s https://krokos.com.tr/api/v1/health   # {"data":{"status":"ok",…}}
   docker compose ps                             # hepsi healthy
   ```
7. **Güncelleme:** `git pull && docker compose -f docker-compose.yml -f docker-compose.caddy.yml up -d --build`. Yeni migration'lar `migrate` servisiyle otomatik uygulanır.
8. **Yedek alın** (cron ile her gece):
   ```bash
   docker compose exec -T postgres pg_dump -U krokos -Fc krokos > backup-$(date +%F).dump
   ```

> **Caddy yerine kendi Nginx/Certbot'unuz varsa** Caddy katmanını kullanmayın. Düz `docker-compose.yml` ile web'i `127.0.0.1:8080`'e bağlayın (`WEB_PORT=127.0.0.1:8080`) ve host Nginx'inden `proxy_pass http://127.0.0.1:8080;` yapın. `X-Forwarded-Proto` başlığını iletin; HSTS buna göre eklenir. `X-Forwarded-For` başlığını da iletip `deploy/caddy/real-ip.conf` dosyasını web konteynerine bağlayın, yoksa tüm ziyaretçiler tek bir hız sınırı kovasını paylaşır.

**Proxy zinciri:** Ziyaretçi → Caddy → Nginx (`real-ip.conf` ile gerçek IP'yi alır) → API (`TRUST_PROXY_HOPS=1`). Bu katmanda web portu host'a açılmaz; Nginx'e yalnızca Caddy erişebilir.

### 2. Ücretsiz bulut yayını (Vercel / Cloudflare Pages + Render / Railway + Neon / Supabase)

```text
Tarayıcı ──► Vercel veya Cloudflare Pages ── statik site (CDN)
                     │  /api/*  (aynı origin, proxy)
                     ▼
             Render veya Railway ── API konteyneri (apps/api/Dockerfile)
                     │
                     ▼
             Neon veya Supabase ── PostgreSQL          Redis: yok (graceful degradation)
```

**Redis'siz çalışma:** `REDIS_URL` boş bırakıldığında API çökmez:

- Menü her istekte doğrudan PostgreSQL'den okunur (önbellek yok).
- Hız sınırı sayaçları her API örneği için bellekte tutulur.
- `/api/v1/health` yanıtı `200 degraded` olur.

Tek örnekli ücretsiz kurulumda bu yeterlidir. İsterseniz ücretsiz bir Redis'i (ör. Upstash, `rediss://…`) sonradan `REDIS_URL`'e yazabilirsiniz.

#### Adım 1 — Veritabanı

**Neon**

1. <https://neon.tech> → yeni proje oluşturun; bölge olarak Frankfurt (`aws-eu-central-1`) seçin.
2. *Connect* penceresinden iki bağlantı adresi alın:
   - **Havuzlu (pooled):** host'unda `-pooler` geçer. Bunu `DATABASE_URL` olarak kullanın ve sonuna `?sslmode=require&pgbouncer=true` ekleyin.
   - **Doğrudan (direct):** Bunu `DIRECT_URL` olarak kullanın ve sonuna `?sslmode=require` ekleyin. Prisma migration'ları bunu kullanır.

**Supabase**

1. <https://supabase.com> → yeni proje oluşturun; bölge olarak Frankfurt seçin.
2. *Connect → Session pooler* bağlantısını (port **5432**) kopyalayın. Hem `DATABASE_URL` hem `DIRECT_URL` için bu adresi kullanın.

> Supabase'in doğrudan bağlantısı (`db.<ref>.supabase.co`) yalnızca IPv6 üzerinden çalışır ve Render ya da Railway'den erişilemez. Transaction pooler (6543) ise migration'lar için uygun değildir.

#### Adım 2 — API (Render veya Railway)

**Render**

1. <https://render.com> → *New → Blueprint* → depoyu seçin. `render.yaml` dosyası `krokos-api` servisini Frankfurt bölgesinde, ücretsiz plan ve Docker ile oluşturur. `JWT_ACCESS_SECRET` otomatik olarak rastgele üretilir.
2. Panelin sorduğu `DATABASE_URL` ve `DIRECT_URL` değerlerini girin (Adım 1'deki adresler). `CORS_ORIGINS` gizli olmadığı için `render.yaml` içinde yazılıdır; sitenin adresi değişirse orada güncelleyin.
3. İlk açılışta `RUN_MIGRATIONS_ON_START=true` olduğu için migration'lar kendiliğinden uygulanır. Bunu `https://krokos-api.onrender.com/api/v1/health` adresinden kontrol edin.

> Render'ın ücretsiz servisi 15 dakika istek almazsa uykuya geçer. Sonraki ilk istek, servis uyanana kadar (yaklaşık bir dakika) bekler. Vercel harici adrese giden istekleri 120 saniyeye kadar beklediği için bu istek zaman aşımına uğramaz, yalnızca yavaş gelir. Kesintisiz hizmet için ücretli bir örneğe geçin.

**Railway (alternatif)**

1. *New Project → Deploy from GitHub repo* ile depoyu seçin. *Root directory* boş kalsın; derleme bağlamı deponun kökü olmalı.
2. *Variables* bölümüne şunları ekleyin:
   - `RAILWAY_DOCKERFILE_PATH=apps/api/Dockerfile`
   - `RUN_MIGRATIONS_ON_START=true`
   - `NODE_ENV=production`
   - `COOKIE_SECURE=true`
   - `TRUST_PROXY_HOPS=2`
   - `JWT_ACCESS_SECRET` (`openssl rand -hex 48` ile üretin)
   - `DATABASE_URL`, `DIRECT_URL`
   - `CORS_ORIGINS`
3. *Settings → Healthcheck Path* alanına `/api/v1/health` yazın. *Networking → Generate Domain* ile servise bir adres verin.

#### Adım 3 — Menüyü ve ilk yöneticiyi yükleyin (bir kez)

Kendi makinenizden çalıştırın. Değerler `.env`'dekileri ezer:

```bash
pnpm db:generate   # Prisma Client yoksa
DATABASE_URL="<DIRECT_URL ile aynı>" DIRECT_URL="<DIRECT_URL>" \
ADMIN_SEED_EMAIL=you@example.com ADMIN_SEED_PASSWORD='<güçlü-parola>' \
pnpm db:seed
```

#### Adım 4 — Frontend (Render, Vercel veya Cloudflare Pages)

**Render statik site (önerilen)**

`render.yaml` siteyi de tanımlar: Blueprint, API'nin yanında `krokos-eylul` adlı ücretsiz statik siteyi kurar (`https://krokos-eylul.onrender.com`). Ek bir adım gerekmez. Statik site uyumaz; yalnızca API uyur.

> Türkiye'de bazı internet sağlayıcıları `*.vercel.app` adreslerinin tamamını engelliyor; site o bağlantılarda hiç açılmaz. Vercel'i kullanacaksanız projeye kendi alan adınızı bağlayın.

**Vercel (kendi alan adınızla)**

1. `apps/web/vercel.json` dosyasındaki `https://krokos-api.onrender.com` adresini kendi API adresinizle değiştirin ve commit edin.
2. <https://vercel.com> → *Add New → Project* → depoyu seçin → *Root Directory* olarak `apps/web` girin. Framework, kurulum ve derleme komutları `vercel.json`'dan okunur. pnpm workspace kökten kurulur.
3. Yayından sonra API'deki `CORS_ORIGINS` değerini Vercel adresinizle güncelleyin (birden fazlaysa virgülle ayırın).

`vercel.json` şu üç şeyi yapar:

- `/api/*` isteklerini API'ye iletir.
- Diğer yolları `index.html`'e yönlendirir (SPA fallback).
- Nginx'teki güvenlik başlıklarının ve CSP'nin aynısını gönderir. Eşlik `apps/web/test/deploy-headers.test.ts` ile denetlenir.

**Cloudflare Pages (alternatif)**

1. *Workers & Pages → Create → Pages → Connect to Git* ile depoyu seçin.
2. Derleme ayarlarını girin:
   - Root directory: `apps/web`
   - Build command: `pnpm run build`
   - Output: `dist`
   - Ortam değişkenleri: `NODE_VERSION=22`, `PNPM_VERSION=10.28.0`
3. *Settings → Variables* bölümüne `API_ORIGIN=https://krokos-api.onrender.com` ekleyin.

Cloudflare'in `_redirects` dosyası başka bir alan adına proxy yapamaz. Bu yüzden `/api/*` isteklerini `apps/web/functions/api/[[path]].ts` dosyasındaki Pages Function iletir. Bu fonksiyon `X-Forwarded-For` başlığını ziyaretçinin gerçek IP'siyle değiştirir; böylece IP taklit edilemez. Güvenlik başlıkları `public/_headers` dosyasından gelir. SPA fallback'i Pages kendisi yapar.

#### Adım 5 — Son kontrol

```bash
curl -s https://<site>/api/v1/health   # status "degraded" (Redis yok) beklenir
```

Ardından siteyi açın: menü, sepet teklifi ve `/admin/login` ile giriş çalışmalı. Sayfayı yenilediğinizde oturum korunmalı; bu, yenileme çerezinin birinci taraf olduğunu gösterir.

| Değişken | Vercel / CF → Render / Railway |
| --- | --- |
| `TRUST_PROXY_HOPS` | `2` (ziyaretçi → CDN proxy → platform proxy → API) |
| `COOKIE_SECURE` | `true` |
| `CORS_ORIGINS` | sitenin tam adresi (`https://…`) |
| `REDIS_URL` | boş (degraded) ya da `rediss://…` |
| `RUN_MIGRATIONS_ON_START` | `true` |

## Docker

| Servis | İmaj | Erişim |
| --- | --- | --- |
| `postgres` | `postgres:16-alpine` | `127.0.0.1:5432` |
| `redis` | `redis:7-alpine` (parolalı, AOF açık) | `127.0.0.1:6379` |
| `migrate` | API imajı, `prisma migrate deploy` çalıştırıp çıkar | — |
| `api` | `apps/api/Dockerfile` | Yalnızca iç ağ (Nginx üzerinden) |
| `web` | `apps/web/Dockerfile` (Alpine + Nginx + Brotli) | `http://localhost:8080` |

API ancak migration başarıyla bittikten ve Redis sağlıklı olduktan sonra başlar. Web servisi de API sağlıklı olana kadar bekler. Compose API'yi `NODE_ENV=production` ile çalıştırır. Üretim modunda `.env.example`'daki `change-me` değerleri reddedilir. Bu yüzden tam yığını açmadan önce `.env` içindeki parolaları ve `JWT_ACCESS_SECRET`'ı değiştirin. Seed, makinenizden `pnpm db:seed` ile compose'daki veritabanına (127.0.0.1:5432) yapılır.

**Nginx** statik dosyaları Brotli/Gzip ile sunar. `/assets/` altındaki parmak izli dosyalar bir yıl önbellekte tutulur, `index.html` ise her istekte yeniden doğrulanır. `/api/` istemci başına hız sınırıyla API'ye yönlendirilir. Bilinmeyen yollar SPA'ya düşer. CSP ve diğer güvenlik başlıkları tek bir yerden gönderilir. TLS'nin önde (host Nginx/Caddy, Cloudflare) sonlandırılması beklenir; HSTS yalnızca HTTPS bildirildiğinde eklenir.
