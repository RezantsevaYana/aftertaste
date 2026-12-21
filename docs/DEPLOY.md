# Деплой Aftertaste на сервер

Пошаговая инструкция для первого развёртывания на VPS (Timeweb Cloud или любой другой
с Ubuntu). Короткий чеклист, по которому удобно идти и отмечать шаги:
[DEPLOY_CHECKLIST.md](DEPLOY_CHECKLIST.md).

## Как это устроено

```
Посетитель ──https──▶ Caddy (80/443, сертификат) ──▶ nginx фронтенда ──/api──▶ NestJS ──▶ PostgreSQL
                       └────────────── всё внутри Docker на одном сервере ──────────────┘
```

- `compose.yaml` — общая основа (локально и на сервере).
- `compose.prod.yaml` — надстройка для сервера: Caddy с HTTPS, обязательный пароль БД,
  Secure-cookie, БД и фронтенд не торчат наружу, Adminer выключен.
- `deploy/production.env.example` — шаблон `.env` для сервера.
- `deploy/backup.sh` — резервная копия БД.

**Локальная и production-база разные.** Локальная живёт в Docker-томе на твоём компьютере,
production — в Docker-томе на сервере. Код переносится через git, данные — нет: на сервере
стартует пустая БД, миграции Prisma создают таблицы при запуске бэкенда.

## 0. Что понадобится

| Что | Где | Примечание |
| --- | --- | --- |
| VPS | Timeweb Cloud → «Облачные серверы» | Не обычный «виртуальный хостинг»: там нельзя запустить Docker |
| Домен | Timeweb, REG.RU или другой регистратор | Например `aftertaste.ru` |
| Почта с домена | Яндекс 360 для бизнеса, почта Timeweb или другая | Нужна для писем восстановления пароля |
| SSH-ключ | Твой Mac | Вход на сервер без пароля |

Цены и тарифы меняются — смотри актуальные на сайтах.

## 1. SSH-ключ на Mac

Проверить, есть ли уже ключ:

```sh
ls ~/.ssh/id_ed25519.pub
```

Если файла нет — создать (на вопросы можно нажать Enter; пароль для ключа желателен):

```sh
ssh-keygen -t ed25519 -C "aftertaste-mac"
```

Показать **публичный** ключ, его можно вставлять в панели хостинга:

```sh
cat ~/.ssh/id_ed25519.pub
```

Файл без `.pub` — приватный ключ, его никому не отправлять.

## 2. Сервер в Timeweb Cloud

1. Панель Timeweb Cloud → «Облачные серверы» → «Создать».
2. ОС: **Ubuntu 24.04**.
3. Регион: **Россия** (Москва или Санкт-Петербург). Если пользователи — граждане РФ,
   152-ФЗ требует хранить их персональные данные на территории России.
4. Конфигурация: минимум **2 vCPU, 2 ГБ RAM, 30 ГБ NVMe**. Сборка фронтенда идёт прямо на
   сервере; с 1 ГБ она может не уложиться в память.
5. SSH-ключ: добавить содержимое `~/.ssh/id_ed25519.pub`.
6. Публичный IPv4 — нужен.
7. Создать и записать IP-адрес сервера (дальше — `SERVER_IP`).

Проверить вход:

```sh
ssh root@SERVER_IP
```

При первом входе спросит про fingerprint — ответить `yes`.

## 3. Домен и DNS

В панели регистратора домена (раздел DNS) добавить записи:

| Тип | Имя | Значение |
| --- | --- | --- |
| A | `@` | `SERVER_IP` |

Домен и сервер могут быть у разных компаний: домен на REG.RU, сервер в Timeweb Cloud —
нормальная схема. Переносить домен не нужно, достаточно A-записи у регистратора.

На REG.RU: «Домены» → домен → «DNS-серверы и управление зоной». Сначала убедиться, что
DNS-серверы — бесплатные REG.RU (`ns1.reg.ru`, `ns2.reg.ru`). Затем **удалить** записи,
которые REG.RU создал для страницы-заглушки (A и AAAA для `@` и `www`), и добавить свою
A-запись. Если оставить старую A-запись, браузеры будут попадать то на сервер,
то на заглушку, а Caddy не получит сертификат.

Новый `.ru` начинает работать только после проверки личности владельца у регистратора.

Записи для почты (MX, SPF, DKIM, DMARC) добавляются на шаге 9.

Изменения DNS расходятся от нескольких минут до суток. Проверить с Mac:

```sh
dig +short aftertaste.ru
```

Должен вернуться `SERVER_IP`. **Не запускать приложение, пока DNS не указывает на сервер**:
Caddy не сможет получить сертификат.

## 4. Подготовка сервера

Все команды этого шага — на сервере (`ssh root@SERVER_IP`).

### 4.1. Обновления

```sh
apt update && apt upgrade -y
```

### 4.2. Отдельный пользователь вместо root

```sh
adduser deploy                 # придумать пароль — понадобится для sudo
usermod -aG sudo deploy
mkdir -p /home/deploy/.ssh
cp /root/.ssh/authorized_keys /home/deploy/.ssh/
chown -R deploy:deploy /home/deploy/.ssh
chmod 700 /home/deploy/.ssh && chmod 600 /home/deploy/.ssh/authorized_keys
```

В **новом** окне терминала проверить: `ssh deploy@SERVER_IP`. Только если вход работает,
запретить вход по паролю и под root:

```sh
sudo nano /etc/ssh/sshd_config.d/99-hardening.conf
```

Вставить:

```
PasswordAuthentication no
PermitRootLogin no
```

```sh
sudo systemctl restart ssh
```

Старое окно не закрывать, пока не убедишься, что `ssh deploy@SERVER_IP` всё ещё входит.

### 4.3. Файрвол

```sh
sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443
sudo ufw enable
sudo ufw status
```

Docker публикует порты в обход ufw, поэтому в `compose.prod.yaml` наружу открыт только Caddy,
а остальные сервисы либо без портов, либо только на `127.0.0.1`.

### 4.4. Swap (подушка для памяти при сборке)

```sh
sudo fallocate -l 2G /swapfile
sudo chmod 600 /swapfile
sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 4.5. Docker

Официальный скрипт установки Docker Engine и плагина Compose:

```sh
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker deploy
```

Выйти (`exit`) и зайти снова, чтобы группа применилась. Проверка:

```sh
docker run --rm hello-world
docker compose version
```

## 5. Код на сервере

Деплоится ветка `main`: перед этим все изменения должны быть закоммичены и запушены.

**Если репозиторий публичный:**

```sh
git clone https://github.com/RezantsevaYana/aftertaste.git ~/aftertaste
```

**Если приватный** — нужен deploy key (ключ только для чтения этого репозитория):

```sh
ssh-keygen -t ed25519 -C "aftertaste-server" -f ~/.ssh/github_deploy -N ""
cat ~/.ssh/github_deploy.pub
```

GitHub → репозиторий → Settings → Deploy keys → Add deploy key → вставить ключ,
**без** галочки «Allow write access». Затем:

```sh
cat >> ~/.ssh/config <<'EOF'
Host github.com
  IdentityFile ~/.ssh/github_deploy
EOF
git clone git@github.com:RezantsevaYana/aftertaste.git ~/aftertaste
```

## 6. Настройки (.env)

```sh
cd ~/aftertaste
cp deploy/production.env.example .env
openssl rand -hex 24          # скопировать результат — это пароль БД
nano .env
```

Заполнить:

- `APP_DOMAIN` — домен без `https://`, например `aftertaste.ru`.
- `POSTGRES_PASSWORD` — сгенерированный пароль.
- `SMTP_*` — после шага 9 (можно оставить пустыми для первого запуска: приложение
  заработает, но письма восстановления пароля уходить не будут).
- `LEGAL_CONTACT_EMAIL` — ящик для обращений.

Сохранить: `Ctrl+O`, `Enter`, выйти: `Ctrl+X`. Закрыть файл от чужих глаз:

```sh
chmod 600 .env
```

`.env` в git не попадает. Пароль БД стоит сохранить в менеджер паролей.

## 7. Первый запуск

```sh
cd ~/aftertaste
docker compose up -d --build
```

Строка `COMPOSE_FILE` в `.env` подключает `compose.prod.yaml` автоматически.
Первая сборка занимает несколько минут.

Проверка:

```sh
docker compose ps                   # все сервисы running / healthy
docker compose logs -f backend      # миграции применились, Nest запустился (Ctrl+C — выйти)
docker compose logs caddy | grep -i certificate
```

Открыть `https://твой-домен` в браузере: должен быть замок и экран входа.

Если сертификат не выдался: проверить DNS (шаг 3), что порты 80/443 открыты (шаг 4.3),
и перезапустить `docker compose restart caddy`.

## 8. Свой админский аккаунт

1. На `https://твой-домен` зарегистрироваться своей почтой, как обычный пользователь.
2. На сервере выдать роль:

   ```sh
   cd ~/aftertaste
   docker compose exec backend npm run admin:grant -- твоя@почта
   ```

3. Обновить страницу. В меню аккаунта (стрелка у аватара) появится пункт «Админка»,
   она же открывается по адресу `/admin`.

Роль нельзя выдать через сайт — только этой командой на сервере. Аккаунт администратора
нельзя удалить из интерфейса, поэтому стоит поставить надёжный пароль.

## 9. Почта

Приложение отправляет письма (восстановление пароля) через SMTP — как почтовый клиент,
только автоматически. Нужны ящик на своём домене и пароль для SMTP.

### Вариант А — Яндекс 360 для бизнеса (рекомендуется)

1. Подключить домен в Яндекс 360, подтвердить владение (TXT-запись в DNS).
2. Добавить в DNS записи, которые покажет Яндекс: **MX**, **SPF** (TXT),
   **DKIM** (TXT), и отдельно **DMARC**:
   `_dmarc` TXT `v=DMARC1; p=none; rua=mailto:твоя@почта`.
3. Создать ящик, например `noreply@твой-домен`.
4. В настройках аккаунта этого ящика создать **пароль приложения** для почты.
5. В `.env` на сервере:

   ```
   SMTP_HOST=smtp.yandex.ru
   SMTP_PORT=465
   SMTP_FROM="Aftertaste <noreply@твой-домен>"
   SMTP_USER=noreply@твой-домен
   SMTP_PASSWORD=пароль-приложения
   SMTP_SECURE=true
   SMTP_REQUIRE_TLS=true
   ```

### Вариант Б — почта на домене у Timeweb или другого провайдера

Шаги те же: подключить домен, добавить MX/SPF/DKIM/DMARC, создать ящик; SMTP-сервер,
порт и пароль взять из инструкции провайдера.

### Быстрый временный вариант

Личный ящик Яндекса с паролем приложения (`SMTP_USER=...@yandex.ru`, такой же `SMTP_FROM`).
Работает, но письма идут не с домена сервиса.

### Применить и проверить

```sh
docker compose up -d                       # пересоздаст backend с новыми переменными
docker compose exec backend npm run smtp:check
```

Затем на сайте нажать «Забыли пароль?» для своей почты и проверить, что письмо пришло
(и не в спам), а ссылка ведёт на `https://твой-домен`. Подробности: [SMTP.md](SMTP.md).

## 10. Резервные копии

### Ручной бэкап

```sh
cd ~/aftertaste
./deploy/backup.sh
```

Дампы лежат в `~/aftertaste-backups`, хранятся 14 дней.

### Каждую ночь автоматически

```sh
crontab -e
```

Добавить строку (каждый день в 03:30 по времени сервера):

```
30 3 * * * /home/deploy/aftertaste/deploy/backup.sh >> /home/deploy/aftertaste-backup.log 2>&1
```

### Копия вне сервера

Бэкап на том же сервере не спасёт, если пропадёт сам сервер. Минимум — периодически
забирать копии к себе (с Mac):

```sh
scp 'deploy@SERVER_IP:~/aftertaste-backups/*.sql.gz' ~/Backups/aftertaste/
```

Следующий шаг — автоматическая выгрузка в S3-хранилище (у Timeweb Cloud оно есть).

### Проверка восстановления (сделать хотя бы раз)

Восстановить последний дамп во **временную** базу и посмотреть, что данные на месте:

```sh
cd ~/aftertaste
latest=$(ls -t ~/aftertaste-backups/*.sql.gz | head -1)
docker compose exec -T database sh -c 'createdb -U "$POSTGRES_USER" restore_check'
gunzip -c "$latest" | docker compose exec -T database sh -c 'psql -q -U "$POSTGRES_USER" -d restore_check'
docker compose exec -T database sh -c 'psql -U "$POSTGRES_USER" -d restore_check -c "SELECT count(*) FROM \"User\";"'
docker compose exec -T database sh -c 'dropdb -U "$POSTGRES_USER" restore_check'
```

Восстановление в рабочую базу (при аварии) делается так же, но в `aftertaste` и при
остановленном бэкенде: `docker compose stop backend` → пересоздать базу → залить дамп →
`docker compose start backend`. Перед этим сохранить текущее состояние отдельным бэкапом.

## 11. Выкладка обновлений

Локально: закоммитить, влить в `main`, `git push`. На сервере:

```sh
cd ~/aftertaste
./deploy/backup.sh                 # всегда перед обновлением
git pull
docker compose up -d --build
docker compose logs --tail=50 backend
```

Миграции Prisma применяются автоматически при старте бэкенда (`prisma migrate deploy`).

### Откат

```sh
git log --oneline -5               # найти предыдущий рабочий коммит
git checkout <коммит>
docker compose up -d --build
```

Prisma не откатывает миграции. Если неудачное обновление изменило схему БД,
откат кода может потребовать восстановления бэкапа, сделанного перед обновлением.
Вернуться на актуальный код: `git checkout main && git pull`.

## Adminer на сервере

Adminer по умолчанию выключен. Когда нужно посмотреть БД напрямую:

```sh
docker compose --profile tools up -d database-viewer   # на сервере
ssh -L 8081:127.0.0.1:8081 deploy@SERVER_IP            # на Mac, окно оставить открытым
```

Открыть `http://localhost:8081`: сервер `database`, пользователь и пароль из `.env`.
После работы: `docker compose stop database-viewer`.

Для обычных задач (пользователи, блокировки, записи) хватает `/admin`.

## Полезные команды

```sh
docker compose ps                     # что запущено
docker compose logs -f backend        # логи бэкенда в реальном времени
docker compose restart backend        # перезапуск одного сервиса
docker compose down                   # остановить всё (данные сохраняются)
df -h && docker system df             # место на диске
docker image prune -f                 # удалить старые образы после обновлений
```

**Никогда не запускать на сервере `docker compose down -v`**: флаг `-v` удаляет тома,
то есть production-базу.

## Чек-лист первого запуска

- [ ] `https://домен` открывается с замком, `http://` перенаправляет на `https://`.
- [ ] Регистрация, вход, выход, обновление страницы с сохранением сессии.
- [ ] Добавить запись с фото, найти её, отредактировать, удалить.
- [ ] Свой аккаунт — администратор, пункт «Админка» в меню, `/admin` открывается.
- [ ] Письмо восстановления пароля приходит, ссылка работает.
- [ ] `./deploy/backup.sh` создаёт файл; восстановление во временную базу проверено.
- [ ] cron с бэкапом настроен; копия забрана на Mac.
- [ ] `ssh root@SERVER_IP` и вход по паролю отклоняются.
