<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, private, max-age=0');
header('Pragma: no-cache');
header('Expires: 0');
header('X-Accel-Expires: 0');
header('Vary: Cookie');

if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(204);
    exit;
}

const SESSION_COOKIE = 'technoshine_session';
const MAX_IMAGE_UPLOAD_BYTES = 50 * 1024 * 1024;
const OPTIMIZED_IMAGE_TARGET_BYTES = 3 * 1024 * 1024;
const OPTIMIZED_IMAGE_MAX_DIMENSION = 2400;
const OPTIMIZED_IMAGE_START_QUALITY = 84;
const OPTIMIZED_IMAGE_MIN_QUALITY = 62;

function respond(int $statusCode, array $payload): void
{
    http_response_code($statusCode);
    echo json_encode($payload, JSON_UNESCAPED_SLASHES);
    exit;
}

function body(): array
{
    $payload = json_decode(file_get_contents('php://input') ?: '', true);
    return is_array($payload) ? $payload : [];
}

function databaseConfig(): array
{
    $paths = [
        dirname(__DIR__) . DIRECTORY_SEPARATOR . 'technoshine-db.php',
        __DIR__ . DIRECTORY_SEPARATOR . 'technoshine-db.php',
        dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'technoshine-db.php',
    ];

    foreach ($paths as $path) {
        if (!is_file($path)) {
            continue;
        }

        $config = require $path;
        if (is_array($config)) {
            return selectedDatabaseConfig($config);
        }
    }

    return [];
}

function selectedDatabaseConfig(array $config): array
{
    if (!isset($config['profiles']) || !is_array($config['profiles'])) {
        return $config;
    }

    $profile = getenv('TECHNOSHINE_DB_PROFILE');
    if (!is_string($profile) || trim($profile) === '') {
        $profile = is_scalar($config['active'] ?? null) ? (string)$config['active'] : 'local';
    }
    $profile = trim($profile);

    if (isset($config['profiles'][$profile]) && is_array($config['profiles'][$profile])) {
        return $config['profiles'][$profile];
    }

    if (isset($config['profiles']['local']) && is_array($config['profiles']['local'])) {
        return $config['profiles']['local'];
    }

    return [];
}

function databaseConfigValue(array $config, array $keys, string $envName, string $default, bool $allowEmpty = false): string
{
    $envValue = getenv($envName);
    if (is_string($envValue) && ($allowEmpty || $envValue !== '')) {
        return $envValue;
    }

    foreach ($keys as $key) {
        if (!array_key_exists($key, $config) || !is_scalar($config[$key])) {
            continue;
        }

        $value = (string)$config[$key];
        if ($allowEmpty || $value !== '') {
            return $value;
        }
    }

    return $default;
}

function db(): PDO
{
    $config = databaseConfig();
    $host = databaseConfigValue($config, ['host'], 'TECHNOSHINE_DB_HOST', '127.0.0.1');
    $name = databaseConfigValue($config, ['name', 'database', 'dbname'], 'TECHNOSHINE_DB_NAME', 'technosh_data');
    $user = databaseConfigValue($config, ['user', 'username'], 'TECHNOSHINE_DB_USER', 'root');
    $pass = databaseConfigValue($config, ['pass', 'password'], 'TECHNOSHINE_DB_PASS', '', true);

    $pdo = new PDO(
        "mysql:host={$host};dbname={$name};charset=utf8mb4",
        $user,
        $pass,
        [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        ]
    );

    // Keep TIMESTAMP reads and SQL date comparisons on the same clock on every host.
    // A numeric offset works even when MySQL time-zone tables are not installed.
    $pdo->exec("SET time_zone = '+00:00'");

    return $pdo;
}

function smtpConfigValue(array $config, string $key, string $envName, string $default = ''): string
{
    $envValue = getenv($envName);
    if (is_string($envValue) && $envValue !== '') {
        return $envValue;
    }

    return isset($config[$key]) && is_scalar($config[$key])
        ? (string)$config[$key]
        : $default;
}

function smtpConfig(): array
{
    $paths = [
        dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'technoshine-mail.php',
        dirname(__DIR__) . DIRECTORY_SEPARATOR . 'technoshine-mail.php',
        __DIR__ . DIRECTORY_SEPARATOR . 'technoshine-mail.php',
        dirname(__DIR__, 3) . DIRECTORY_SEPARATOR . 'technoshine-mail.php',
    ];
    $config = [];
    foreach ($paths as $path) {
        if (is_file($path)) {
            $config = require $path;
            break;
        }
    }
    if (!is_array($config)) {
        $config = [];
    }

    $mail = [
        'host' => trim(smtpConfigValue($config, 'host', 'TECHNOSHINE_SMTP_HOST')),
        'port' => (int)smtpConfigValue($config, 'port', 'TECHNOSHINE_SMTP_PORT', '587'),
        'security' => strtolower(trim(smtpConfigValue($config, 'security', 'TECHNOSHINE_SMTP_SECURITY', 'tls'))),
        'username' => smtpConfigValue($config, 'username', 'TECHNOSHINE_SMTP_USER'),
        'password' => smtpConfigValue($config, 'password', 'TECHNOSHINE_SMTP_PASS'),
        'from_email' => trim(smtpConfigValue($config, 'from_email', 'TECHNOSHINE_SMTP_FROM')),
        'from_name' => trim(smtpConfigValue(
            $config,
            'from_name',
            'TECHNOSHINE_SMTP_FROM_NAME',
            'TechnoShine Stonecare & Restoration'
        )),
    ];

    $invalidSettings = [];
    if ($mail['host'] === '' || preg_match('/^[A-Za-z0-9.-]+$/', $mail['host']) !== 1) {
        $invalidSettings[] = 'host';
    }
    if ($mail['port'] < 1 || $mail['port'] > 65535) {
        $invalidSettings[] = 'port';
    }
    if (!in_array($mail['security'], ['ssl', 'tls'], true)) {
        $invalidSettings[] = 'security (must be ssl or tls)';
    }
    if ($mail['username'] === '') {
        $invalidSettings[] = 'username';
    }
    if ($mail['password'] === '') {
        $invalidSettings[] = 'password';
    }
    if (filter_var($mail['from_email'], FILTER_VALIDATE_EMAIL) === false) {
        $invalidSettings[] = 'from_email';
    }
    if ($invalidSettings !== []) {
        throw new RuntimeException(
            'Invalid or missing SMTP settings: ' . implode(', ', $invalidSettings)
        );
    }

    $mail['from_name'] = preg_replace('/[\r\n]+/', '', $mail['from_name']) ?: 'TechnoShine';

    return $mail;
}

function smtpWrite($socket, string $data): void
{
    $offset = 0;
    $length = strlen($data);
    while ($offset < $length) {
        $written = fwrite($socket, substr($data, $offset));
        if ($written === false || $written === 0) {
            throw new RuntimeException('SMTP connection closed while sending data.');
        }
        $offset += $written;
    }
}

function smtpReadResponse($socket, array $expectedCodes): string
{
    $response = '';
    for ($lineNumber = 0; $lineNumber < 100; $lineNumber++) {
        $line = fgets($socket, 515);
        if ($line === false) {
            throw new RuntimeException('SMTP server did not return a response.');
        }

        $response .= $line;
        if (preg_match('/^(\d{3})([ -])/', $line, $matches) !== 1) {
            throw new RuntimeException('SMTP server returned an invalid response.');
        }

        if ($matches[2] === ' ') {
            $code = (int)$matches[1];
            if (!in_array($code, $expectedCodes, true)) {
                throw new RuntimeException('SMTP server rejected a password reset email request.');
            }
            return $response;
        }
    }

    throw new RuntimeException('SMTP server returned too many response lines.');
}

function smtpCommand($socket, string $command, array $expectedCodes): string
{
    smtpWrite($socket, $command . "\r\n");
    return smtpReadResponse($socket, $expectedCodes);
}

function smtpSendPasswordResetCode(array $config, string $recipient, string $otp): void
{
    if (filter_var($recipient, FILTER_VALIDATE_EMAIL) === false) {
        throw new RuntimeException('Password reset recipient email is invalid.');
    }

    $transport = $config['security'] === 'ssl' ? 'ssl' : 'tcp';
    $context = stream_context_create([
        'ssl' => [
            'verify_peer' => true,
            'verify_peer_name' => true,
            'allow_self_signed' => false,
            'peer_name' => $config['host'],
        ],
    ]);
    $errorNumber = 0;
    $errorMessage = '';
    $socket = @stream_socket_client(
        $transport . '://' . $config['host'] . ':' . $config['port'],
        $errorNumber,
        $errorMessage,
        15,
        STREAM_CLIENT_CONNECT,
        $context
    );

    if (!is_resource($socket)) {
        $diagnostic = trim(preg_replace('/[\r\n]+/', ' ', $errorMessage) ?? '');
        if ($diagnostic === '') {
            $diagnostic = 'No socket error details were provided.';
        }
        throw new RuntimeException(sprintf(
            'Could not connect to the configured SMTP server (errno %d): %s',
            $errorNumber,
            substr($diagnostic, 0, 300)
        ));
    }

    stream_set_timeout($socket, 15);
    try {
        smtpReadResponse($socket, [220]);
        $serverName = preg_replace('/[^A-Za-z0-9.-]/', '', (string)($_SERVER['SERVER_NAME'] ?? 'localhost'));
        smtpCommand($socket, 'EHLO ' . ($serverName !== '' ? $serverName : 'localhost'), [250]);

        if ($config['security'] === 'tls') {
            smtpCommand($socket, 'STARTTLS', [220]);
            if (stream_socket_enable_crypto($socket, true, STREAM_CRYPTO_METHOD_TLS_CLIENT) !== true) {
                throw new RuntimeException('Could not establish a secure SMTP connection.');
            }
            smtpCommand($socket, 'EHLO ' . ($serverName !== '' ? $serverName : 'localhost'), [250]);
        }

        smtpCommand($socket, 'AUTH LOGIN', [334]);
        smtpCommand($socket, base64_encode($config['username']), [334]);
        smtpCommand($socket, base64_encode($config['password']), [235]);
        smtpCommand($socket, 'MAIL FROM:<' . $config['from_email'] . '>', [250]);
        smtpCommand($socket, 'RCPT TO:<' . $recipient . '>', [250, 251]);
        smtpCommand($socket, 'DATA', [354]);

        $fromName = '=?UTF-8?B?' . base64_encode($config['from_name']) . '?=';
        $subject = '=?UTF-8?B?' . base64_encode('Your TechnoShine password reset code') . '?=';
        $headers = [
            'Date: ' . gmdate('D, d M Y H:i:s') . ' +0000',
            'From: ' . $fromName . ' <' . $config['from_email'] . '>',
            'To: <' . $recipient . '>',
            'Subject: ' . $subject,
            'MIME-Version: 1.0',
            'Content-Type: text/plain; charset=UTF-8',
            'Content-Transfer-Encoding: 8bit',
        ];
        $messageBody = "Your TechnoShine password reset code is: {$otp}\r\n\r\n"
            . "This code expires in 10 minutes. Do not share it with anyone.\r\n"
            . "If you did not request a password reset, you can ignore this email.";
        $messageBody = preg_replace('/(?m)^\./', '..', $messageBody);
        smtpWrite($socket, implode("\r\n", $headers) . "\r\n\r\n" . $messageBody . "\r\n.\r\n");
        smtpReadResponse($socket, [250]);
        smtpWrite($socket, "QUIT\r\n");
    } finally {
        fclose($socket);
    }
}

function utcDateTime(string $value): string
{
    return (new DateTimeImmutable($value, new DateTimeZone('UTC')))
        ->format(DateTimeInterface::ATOM);
}

function sessionCookieOptions(int $expires): array
{
    $isSecure = (
        (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ||
        (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https')
    );

    return [
        'expires' => $expires,
        'path' => '/',
        'secure' => $isSecure,
        'httponly' => true,
        'samesite' => 'Lax',
    ];
}

function setSessionCookie(string $token, bool $remember): void
{
    $expires = $remember ? time() + 60 * 60 * 24 * 30 : 0;
    setcookie(SESSION_COOKIE, $token, sessionCookieOptions($expires));
}

function clearSessionCookie(): void
{
    setcookie(SESSION_COOKIE, '', sessionCookieOptions(time() - 3600));
}

function currentUser(PDO $pdo): ?array
{
    $token = $_COOKIE[SESSION_COOKIE] ?? '';
    if (!is_string($token) || $token === '') {
        return null;
    }

    $statement = $pdo->prepare(
        'SELECT users.id, users.email, users.role, sessions.remember_me, sessions.created_at, sessions.expires_at
         FROM sessions
         INNER JOIN users ON users.id = sessions.user_id
         WHERE sessions.token_hash = :token_hash
           AND sessions.expires_at > UTC_TIMESTAMP()
         LIMIT 1'
    );
    $statement->execute(['token_hash' => hash('sha256', $token)]);
    $user = $statement->fetch();

    return $user ?: null;
}

function requireUser(PDO $pdo): array
{
    $user = currentUser($pdo);
    if (!$user) {
        respond(401, ['ok' => false, 'message' => 'Unauthenticated.']);
    }

    return $user;
}

function requireAdminOrSuperadmin(PDO $pdo): array
{
    $user = requireUser($pdo);
    if (!in_array(strtolower((string)($user['role'] ?? '')), ['admin', 'superadmin'], true)) {
        respond(403, ['ok' => false, 'message' => 'Administrator or superadmin access is required.']);
    }

    return $user;
}

function jsonArrayField(mixed $value): array
{
    $decoded = json_decode((string)($value ?? '[]'), true);
    return is_array($decoded) ? $decoded : [];
}

function cleanStringArray(mixed $value): array
{
    if (!is_array($value)) {
        return [];
    }

    $items = [];
    foreach ($value as $item) {
        $text = trim((string)$item);
        if ($text !== '') {
            $items[] = $text;
        }
    }

    return array_values(array_unique($items));
}

function cleanHighlightsArray(mixed $value): array
{
    if (!is_array($value)) {
        return [];
    }

    $items = [];
    foreach ($value as $item) {
        if (!is_array($item)) {
            continue;
        }

        $title = trim((string)($item['title'] ?? ''));
        $text = trim((string)($item['text'] ?? ''));
        if ($title !== '' && $text !== '') {
            $items[] = ['title' => $title, 'text' => $text];
        }
    }

    return $items;
}

function helpProductFromRow(array $row): array
{
    $highlights = jsonArrayField($row['highlights'] ?? '[]');
    $legacyIds = jsonArrayField($row['legacy_ids'] ?? '[]');
    $howToUse = jsonArrayField($row['how_to_use'] ?? '[]');
    $safetyNotes = jsonArrayField($row['safety_notes'] ?? '[]');
    $productCode = (string)($row['product_code'] ?? '');

    return [
        'productCode' => $productCode,
        'slug' => (string)($row['slug'] ?? ''),
        'legacyIds' => $legacyIds,
        'brand' => (string)($row['brand'] ?? 'TECHNOSHINE'),
        'name' => (string)($row['name'] ?? $productCode),
        'surface' => (string)($row['surface'] ?? ''),
        'headline' => (string)($row['headline'] ?? ''),
        'description' => (string)($row['description'] ?? ''),
        'highlights' => $highlights,
        'howToUseImage' => [
            'src' => (string)($row['how_to_use_image_url'] ?? ''),
            'alt' => (string)($row['how_to_use_image_alt'] ?? ''),
            'caption' => (string)($row['how_to_use_image_caption'] ?? ''),
        ],
        'howToUse' => $howToUse,
        'safetyNotes' => $safetyNotes,
        'isPublished' => (bool)($row['is_published'] ?? false),
        'createdAt' => (string)($row['created_at'] ?? ''),
        'updatedAt' => (string)($row['updated_at'] ?? ''),
    ];
}

function employeeFromRow(array $row): array
{
    return [
        'id' => (string)$row['id'],
        'name' => (string)$row['name'],
        'position' => (string)$row['position'],
        'department' => (string)$row['department'],
        'orgGroup' => (string)($row['org_group'] ?? 'staff'),
        'employeeId' => (string)$row['employee_id'],
        'reportsTo' => (string)($row['reports_to_employee_id'] ?? ''),
        'photoUrl' => (string)($row['photo_url'] ?? ''),
        'isPublished' => ($row['status'] ?? 'active') === 'active' && empty($row['deleted_at']),
        'deletedAt' => $row['deleted_at'] ?: null,
    ];
}

function ensureEmployeeOrgGroupColumn(PDO $pdo): void
{
    $database = (string)$pdo->query('SELECT DATABASE()')->fetchColumn();
    $statement = $pdo->prepare(
        "SELECT COUNT(*)
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = :database
           AND TABLE_NAME = 'employees'
           AND COLUMN_NAME = 'org_group'"
    );
    $statement->execute(['database' => $database]);

    if ((int)$statement->fetchColumn() > 0) {
        return;
    }

    $pdo->exec(
        "ALTER TABLE employees
         ADD COLUMN org_group ENUM('board', 'leadership', 'dept', 'staff') NOT NULL DEFAULT 'staff'
         AFTER department"
    );
    $pdo->exec(
        "UPDATE employees
         SET org_group = CASE
           WHEN department = 'Board / Ownership' THEN 'board'
           WHEN department = 'Leadership' THEN 'leadership'
           WHEN employee_id IN ('ORG-TECH-001', '23-003', '24-015', 'ORG-IT-001') THEN 'dept'
           ELSE 'staff'
         END"
    );
}

function migrateEmployeeHierarchy(PDO $pdo): void
{
    $updates = [
        ['ORG-OPSMGR-001', 'Operations Mgr', 'ORG-TECH-001', 'Operations Manager 1', 'ORG-TECH-001'],
        ['ORG-OPSMGR-002', 'Operations Mgr', 'ORG-TECH-001', 'Operations Manager 2', 'ORG-TECH-001'],
        ['26-001', 'Rider Liaison', '24-015', 'Rider / Liaison', 'MLR-001'],
        ['ORG-OFFICEAID-001', 'Office Aid', '24-015', 'Office Aide', 'MLR-001'],
        ['ORG-ITASSIST-001', 'IT Assistant', 'ORG-GRAPHIC-001', 'IT Assistant', 'ORG-IT-001'],
    ];
    $statement = $pdo->prepare(
        "UPDATE employees
         SET position = :position,
             reports_to_employee_id = :reports_to
         WHERE employee_id = :employee_id
           AND position = :legacy_position
           AND COALESCE(reports_to_employee_id, '') = :legacy_reports_to"
    );

    foreach ($updates as [$employeeId, $legacyPosition, $legacyReportsTo, $position, $reportsTo]) {
        $statement->execute([
            'employee_id' => $employeeId,
            'legacy_position' => $legacyPosition,
            'legacy_reports_to' => $legacyReportsTo,
            'position' => $position,
            'reports_to' => $reportsTo,
        ]);
    }
}

function ensureSocialReelsTable(PDO $pdo): void
{
    $database = (string)$pdo->query('SELECT DATABASE()')->fetchColumn();
    $exists = $pdo->prepare(
        "SELECT COUNT(*)
         FROM INFORMATION_SCHEMA.TABLES
         WHERE TABLE_SCHEMA = :database
           AND TABLE_NAME = 'social_reels'"
    );
    $exists->execute(['database' => $database]);
    $tableAlreadyExists = (int)$exists->fetchColumn() > 0;

    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS social_reels (
          id VARCHAR(80) NOT NULL,
          title VARCHAR(190) NOT NULL,
          href VARCHAR(500) NOT NULL,
          sort_order INT UNSIGNED NOT NULL DEFAULT 0,
          is_published TINYINT(1) NOT NULL DEFAULT 1,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY social_reels_sort_order_index (sort_order),
          KEY social_reels_is_published_index (is_published)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );

    if ($tableAlreadyExists) {
        return;
    }

    $statement = $pdo->prepare(
        'INSERT INTO social_reels (id, title, href, sort_order, is_published)
         VALUES (:id, :title, :href, :sort_order, :is_published)'
    );

    $seedReels = [
        ['company-reel-01', 'Project Reel 01', 'https://www.facebook.com/reel/830650776652467', 1],
        ['company-reel-02', 'Project Reel 02', 'https://www.facebook.com/reel/4472370363007058', 2],
    ];

    foreach ($seedReels as $reel) {
        $statement->execute([
            'id' => $reel[0],
            'title' => $reel[1],
            'href' => $reel[2],
            'sort_order' => $reel[3],
            'is_published' => 1,
        ]);
    }
}

function ensureGalleryImagesTable(PDO $pdo): void
{
    $database = (string)$pdo->query('SELECT DATABASE()')->fetchColumn();
    $exists = $pdo->prepare(
        "SELECT COUNT(*)
         FROM INFORMATION_SCHEMA.TABLES
         WHERE TABLE_SCHEMA = :database
           AND TABLE_NAME = 'gallery_images'"
    );
    $exists->execute(['database' => $database]);
    $tableAlreadyExists = (int)$exists->fetchColumn() > 0;

    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS gallery_images (
          id VARCHAR(80) NOT NULL,
          title VARCHAR(190) NOT NULL,
          location VARCHAR(190) NOT NULL DEFAULT '',
          image_url VARCHAR(500) NOT NULL,
          alt_text VARCHAR(255) NOT NULL DEFAULT '',
          sort_order INT UNSIGNED NOT NULL DEFAULT 0,
          is_featured TINYINT(1) NOT NULL DEFAULT 0,
          is_hero TINYINT(1) NOT NULL DEFAULT 0,
          is_published TINYINT(1) NOT NULL DEFAULT 1,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY gallery_images_sort_order_index (sort_order),
          KEY gallery_images_is_published_index (is_published),
          KEY gallery_images_is_featured_index (is_featured),
          KEY gallery_images_is_hero_index (is_hero)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );

    if ($tableAlreadyExists) {
        return;
    }

    $statement = $pdo->prepare(
        'INSERT INTO gallery_images
          (id, title, location, image_url, alt_text, sort_order, is_featured, is_hero, is_published)
         VALUES
          (:id, :title, :location, :image_url, :alt_text, :sort_order, :is_featured, :is_hero, :is_published)'
    );

    $seedImages = [
        ['gallery-1', 'Marble Floor Polish', 'Polished stone surface', 'images/client-images/gallery-1.jpg', 1, 0],
        ['gallery-2', 'Commercial Hallway', 'High-traffic stone care', 'images/client-images/gallery-2.jpg', 2, 1],
        ['gallery-3', 'Hotel Lobby Restoration', 'Premium floor finish', 'images/client-images/gallery-3.jpg', 3, 1],
        ['gallery-9', 'Interior Floor Care', 'Detail cleaning', 'images/client-images/gallery-9.jpg', 4, 1],
        ['gallery-10', 'Detail Cleaning', 'Natural stone polishing', 'images/client-images/gallery-10.jpg', 5, 0],
        ['gallery-11', 'Natural Stone Polishing', 'Premium floor finish', 'images/client-images/gallery-11.jpg', 6, 0],
        ['gallery-12', 'Premium Floor Finish', 'Restored stone shine', 'images/client-images/gallery-12.jpg', 7, 0],
        ['gallery-13', 'Gloss Recovery', 'Surface refinishing', 'images/client-images/gallery-13.jpg', 8, 0],
        ['gallery-14', 'Surface Refinishing', 'Protected polished floor', 'images/client-images/gallery-14.jpg', 9, 0],
        ['gallery-15', 'Protected Finish', 'Polished stone surface', 'images/client-images/gallery-15.jpg', 10, 0],
    ];

    foreach ($seedImages as [$id, $title, $location, $imageUrl, $sortOrder, $isHero]) {
        $statement->execute([
            'id' => $id,
            'title' => $title,
            'location' => $location,
            'image_url' => $imageUrl,
            'alt_text' => $title,
            'sort_order' => $sortOrder,
            'is_featured' => $sortOrder <= 3 ? 1 : 0,
            'is_hero' => $isHero,
            'is_published' => 1,
        ]);
    }
}

function ensureVisitorSessionsTable(PDO $pdo): void
{
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS visitor_sessions (
          visitor_id VARCHAR(80) NOT NULL,
          last_path VARCHAR(500) NOT NULL DEFAULT '/',
          user_agent_hash CHAR(64) NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          last_seen_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (visitor_id),
          KEY visitor_sessions_last_seen_index (last_seen_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );
}

function ensureVisitorEventsTable(PDO $pdo): void
{
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS visitor_events (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          visitor_id VARCHAR(80) NOT NULL,
          visit_id VARCHAR(80) NOT NULL,
          event_type ENUM('page_view', 'heartbeat') NOT NULL DEFAULT 'page_view',
          path VARCHAR(500) NOT NULL DEFAULT '/',
          device_type ENUM('desktop', 'mobile', 'tablet', 'unknown') NOT NULL DEFAULT 'unknown',
          user_agent_hash CHAR(64) NULL,
          occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY visitor_events_occurred_at_index (occurred_at),
          KEY visitor_events_visit_id_index (visit_id),
          KEY visitor_events_event_type_index (event_type),
          KEY visitor_events_device_type_index (device_type)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );
}

function sanitizeTrackingToken(string $value): string
{
    return substr((string)preg_replace('/[^a-zA-Z0-9_-]/', '', $value), 0, 80);
}

function normalizeTrackingEventType(string $eventType): string
{
    return $eventType === 'page_view' ? 'page_view' : 'heartbeat';
}

function normalizeVisitorDeviceType(string $deviceType, string $userAgent): string
{
    $deviceType = strtolower(trim($deviceType));
    if (in_array($deviceType, ['desktop', 'mobile', 'tablet', 'unknown'], true)) {
        return $deviceType;
    }

    $userAgent = strtolower($userAgent);
    if ($userAgent === '') {
        return 'unknown';
    }

    if (preg_match('/ipad|tablet|kindle|playbook|silk|android(?!.*mobile)/i', $userAgent)) {
        return 'tablet';
    }

    if (preg_match('/mobi|iphone|ipod|android|blackberry|phone|opera mini|windows phone/i', $userAgent)) {
        return 'mobile';
    }

    return 'desktop';
}

function ensureTestimonialsTable(PDO $pdo): void
{
    $database = (string)$pdo->query('SELECT DATABASE()')->fetchColumn();
    $exists = $pdo->prepare(
        "SELECT COUNT(*)
         FROM INFORMATION_SCHEMA.TABLES
         WHERE TABLE_SCHEMA = :database
           AND TABLE_NAME = 'testimonials'"
    );
    $exists->execute(['database' => $database]);
    $tableAlreadyExists = (int)$exists->fetchColumn() > 0;

    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS testimonials (
          id VARCHAR(80) NOT NULL,
          quote_text TEXT NOT NULL,
          client_name VARCHAR(190) NOT NULL,
          rating TINYINT UNSIGNED NOT NULL DEFAULT 5,
          sort_order INT UNSIGNED NOT NULL DEFAULT 0,
          is_published TINYINT(1) NOT NULL DEFAULT 1,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY testimonials_sort_order_index (sort_order),
          KEY testimonials_is_published_index (is_published)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );

    if ($tableAlreadyExists) {
        return;
    }

    $statement = $pdo->prepare(
        'INSERT INTO testimonials (id, quote_text, client_name, rating, sort_order, is_published)
         VALUES (:id, :quote_text, :client_name, :rating, :sort_order, :is_published)'
    );

    $seedTestimonials = [
        [
            'hotel-lobby-client',
            'The lobby floor looked dull before the service. After polishing, the shine came back and the space looked ready for guests again.',
            'Hotel Lobby Client',
        ],
        [
            'marble-restoration-client',
            'Technoshine explained the process clearly, protected the area, and finished the marble restoration with a clean glossy result.',
            'Marble Restoration Client',
        ],
        [
            'commercial-tile-client',
            'Our tiles had heavy stains from daily traffic. The team cleaned the surface well and made the floor much easier to maintain.',
            'Commercial Tile Client',
        ],
        [
            'granite-care-client',
            'The granite counters looked newer after treatment. We appreciated the careful work and the simple maintenance advice after the job.',
            'Granite Care Client',
        ],
        [
            'property-admin-client',
            'The before and after difference was easy to see. We would recommend Technoshine for clients who need professional stone care.',
            'Property Admin Client',
        ],
    ];

    foreach ($seedTestimonials as $index => [$id, $quote, $clientName]) {
        $statement->execute([
            'id' => $id,
            'quote_text' => $quote,
            'client_name' => $clientName,
            'rating' => 5,
            'sort_order' => $index + 1,
            'is_published' => 1,
        ]);
    }
}

function contentFromRow(array $row): array
{
    return [
        'id' => (string)$row['id'],
        'key' => (string)$row['section_key'],
        'title' => (string)$row['title'],
        'body' => (string)($row['body_text'] ?? ''),
        'updatedAt' => (string)$row['updated_at'],
    ];
}

function servicePageFromRow(array $row, array $images): array
{
    return [
        'id' => (string)$row['id'],
        'slug' => (string)$row['slug'],
        'title' => (string)$row['title'],
        'summary' => (string)$row['summary'],
        'heroImageUrl' => (string)$row['hero_image_url'],
        'images' => $images,
        'updatedAt' => (string)$row['updated_at'],
    ];
}

function serviceImageFromRow(array $row): array
{
    return [
        'id' => (string)$row['id'],
        'imageUrl' => (string)$row['image_url'],
        'altText' => (string)$row['alt_text'],
        'caption' => (string)$row['caption'],
        'sortOrder' => (int)$row['sort_order'],
    ];
}

function socialReelFromRow(array $row): array
{
    return [
        'id' => (string)$row['id'],
        'title' => (string)$row['title'],
        'href' => (string)$row['href'],
        'sortOrder' => (int)$row['sort_order'],
        'isPublished' => (bool)$row['is_published'],
        'createdAt' => (string)$row['created_at'],
        'updatedAt' => (string)$row['updated_at'],
    ];
}

function galleryImageFromRow(array $row): array
{
    return [
        'id' => (string)$row['id'],
        'title' => (string)$row['title'],
        'location' => (string)($row['location'] ?? ''),
        'imageUrl' => (string)$row['image_url'],
        'altText' => (string)($row['alt_text'] ?? ''),
        'sortOrder' => (int)$row['sort_order'],
        'isFeatured' => (bool)$row['is_featured'],
        'isHero' => (bool)$row['is_hero'],
        'isPublished' => (bool)$row['is_published'],
        'createdAt' => (string)$row['created_at'],
        'updatedAt' => (string)$row['updated_at'],
    ];
}

function testimonialFromRow(array $row): array
{
    return [
        'id' => (string)$row['id'],
        'quote' => (string)$row['quote_text'],
        'clientName' => (string)$row['client_name'],
        'rating' => (int)$row['rating'],
        'sortOrder' => (int)$row['sort_order'],
        'isPublished' => (bool)$row['is_published'],
        'createdAt' => (string)$row['created_at'],
        'updatedAt' => (string)$row['updated_at'],
    ];
}

function uploadErrorMessage(int $error): string
{
    return match ($error) {
        UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE => 'Uploaded image exceeded the server upload limit before it could be optimized.',
        UPLOAD_ERR_PARTIAL => 'Image upload was interrupted. Please try again.',
        UPLOAD_ERR_NO_FILE => 'Choose an image to upload.',
        default => 'Image upload failed.',
    };
}

function uploadSafeSegment(string $value): string
{
    $segment = strtolower(trim((string)preg_replace('/[^a-z0-9]+/i', '-', $value), '-'));
    return $segment !== '' ? $segment : 'image';
}

function uploadedImageResource(string $path, string $mimeType)
{
    if (!extension_loaded('gd')) {
        throw new RuntimeException('Image optimizer is unavailable on this server.');
    }

    $image = match ($mimeType) {
        'image/jpeg' => function_exists('imagecreatefromjpeg') ? @imagecreatefromjpeg($path) : false,
        'image/png' => function_exists('imagecreatefrompng') ? @imagecreatefrompng($path) : false,
        'image/webp' => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($path) : false,
        default => false,
    };

    if (!$image) {
        throw new RuntimeException('Uploaded image could not be opened for optimization.');
    }

    return $image;
}

function createOptimizedUpload(string $sourcePath, string $mimeType, string $targetPath): string
{
    $source = uploadedImageResource($sourcePath, $mimeType);
    $sourceWidth = imagesx($source);
    $sourceHeight = imagesy($source);

    if ($sourceWidth <= 0 || $sourceHeight <= 0) {
        imagedestroy($source);
        throw new RuntimeException('Uploaded image dimensions are invalid.');
    }

    $scale = min(1, OPTIMIZED_IMAGE_MAX_DIMENSION / max($sourceWidth, $sourceHeight));
    $targetWidth = max(1, (int)round($sourceWidth * $scale));
    $targetHeight = max(1, (int)round($sourceHeight * $scale));
    $canvas = imagecreatetruecolor($targetWidth, $targetHeight);

    if (!$canvas) {
        imagedestroy($source);
        throw new RuntimeException('Image optimizer could not prepare the image.');
    }

    $background = imagecolorallocate($canvas, 255, 255, 255);
    imagefilledrectangle($canvas, 0, 0, $targetWidth, $targetHeight, $background);
    imagecopyresampled(
        $canvas,
        $source,
        0,
        0,
        0,
        0,
        $targetWidth,
        $targetHeight,
        $sourceWidth,
        $sourceHeight
    );
    imageinterlace($canvas, true);

    $temporaryTarget = $targetPath . '.tmp-' . bin2hex(random_bytes(4));
    $quality = OPTIMIZED_IMAGE_START_QUALITY;

    while ($quality >= OPTIMIZED_IMAGE_MIN_QUALITY) {
        if (!imagejpeg($canvas, $temporaryTarget, $quality)) {
            imagedestroy($canvas);
            imagedestroy($source);
            @unlink($temporaryTarget);
            throw new RuntimeException('Optimized image could not be written.');
        }

        clearstatcache(true, $temporaryTarget);
        $optimizedSize = is_file($temporaryTarget) ? filesize($temporaryTarget) : 0;
        if ($optimizedSize > 0 && $optimizedSize <= OPTIMIZED_IMAGE_TARGET_BYTES) {
            break;
        }

        $quality -= 8;
    }

    imagedestroy($canvas);
    imagedestroy($source);

    if (!is_file($temporaryTarget) || filesize($temporaryTarget) <= 0) {
        @unlink($temporaryTarget);
        throw new RuntimeException('Optimized image is empty.');
    }

    return $temporaryTarget;
}

function moveOptimizedUpload(string $optimizedPath, string $targetPath): int
{
    if (is_file($targetPath)) {
        @unlink($targetPath);
    }

    if (!@rename($optimizedPath, $targetPath)) {
        @unlink($optimizedPath);
        throw new RuntimeException('Optimized image could not be saved.');
    }

    clearstatcache(true, $targetPath);
    return (int)filesize($targetPath);
}

function relativeImagePath(string $path): string
{
    $pathOnly = parse_url($path, PHP_URL_PATH);
    $relativePath = is_string($pathOnly) && $pathOnly !== '' ? $pathOnly : $path;

    return str_replace('\\', '/', ltrim($relativePath, '/'));
}

function deleteManagedServiceImage(string $siteRoot, string $path): void
{
    $relativePath = relativeImagePath($path);
    if (
        !str_starts_with($relativePath, 'images/services/') &&
        !str_starts_with($relativePath, 'uploads/services/')
    ) {
        return;
    }

    $rootPath = realpath($siteRoot);
    $targetPath = realpath($siteRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relativePath));
    if (!$rootPath || !$targetPath || !str_starts_with($targetPath, $rootPath . DIRECTORY_SEPARATOR)) {
        return;
    }

    if (is_file($targetPath)) {
        @unlink($targetPath);
    }
}

function deleteManagedGalleryImage(string $siteRoot, string $path): void
{
    $relativePath = relativeImagePath($path);
    if (!str_starts_with($relativePath, 'uploads/gallery/')) {
        return;
    }

    $rootPath = realpath($siteRoot);
    $targetPath = realpath($siteRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relativePath));
    if (!$rootPath || !$targetPath || !str_starts_with($targetPath, $rootPath . DIRECTORY_SEPARATOR)) {
        return;
    }

    if (is_file($targetPath)) {
        @unlink($targetPath);
    }
}

function deleteManagedContentImage(string $siteRoot, string $path): void
{
    $relativePath = relativeImagePath($path);
    if (!str_starts_with($relativePath, 'uploads/content/')) {
        return;
    }

    $rootPath = realpath($siteRoot);
    $targetPath = realpath($siteRoot . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relativePath));
    if (!$rootPath || !$targetPath || !str_starts_with($targetPath, $rootPath . DIRECTORY_SEPARATOR)) {
        return;
    }

    if (is_file($targetPath)) {
        @unlink($targetPath);
    }
}

function databaseName(PDO $pdo): string
{
    return (string)$pdo->query('SELECT DATABASE()')->fetchColumn();
}

function tableColumnExists(PDO $pdo, string $table, string $column): bool
{
    $statement = $pdo->prepare(
        "SELECT COUNT(*)
         FROM INFORMATION_SCHEMA.COLUMNS
         WHERE TABLE_SCHEMA = :database
           AND TABLE_NAME = :table
           AND COLUMN_NAME = :column"
    );
    $statement->execute([
        'database' => databaseName($pdo),
        'table' => $table,
        'column' => $column,
    ]);

    return (int)$statement->fetchColumn() > 0;
}

function tableExists(PDO $pdo, string $table): bool
{
    $statement = $pdo->prepare(
        "SELECT COUNT(*)
         FROM INFORMATION_SCHEMA.TABLES
         WHERE TABLE_SCHEMA = :database
           AND TABLE_NAME = :table"
    );
    $statement->execute([
        'database' => databaseName($pdo),
        'table' => $table,
    ]);

    return (int)$statement->fetchColumn() > 0;
}

function tableIndexExists(PDO $pdo, string $table, string $indexName): bool
{
    $statement = $pdo->prepare(
        "SELECT COUNT(*)
         FROM INFORMATION_SCHEMA.STATISTICS
         WHERE TABLE_SCHEMA = :database
           AND TABLE_NAME = :table
           AND INDEX_NAME = :index_name"
    );
    $statement->execute([
        'database' => databaseName($pdo),
        'table' => $table,
        'index_name' => $indexName,
    ]);

    return (int)$statement->fetchColumn() > 0;
}

function ensurePasswordResetsTable(PDO $pdo): void
{
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS password_resets (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            user_id BIGINT UNSIGNED NOT NULL,
            otp_hash VARCHAR(255) NOT NULL,
            otp_expires_at DATETIME NOT NULL,
            otp_attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
            otp_verified_at DATETIME NULL,
            reset_token_hash CHAR(64) NULL,
            reset_expires_at DATETIME NULL,
            used_at DATETIME NULL,
            created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY password_resets_token_hash_unique (reset_token_hash),
            KEY password_resets_user_created_index (user_id, created_at),
            KEY password_resets_created_index (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );
}

function requirePasswordResetStorage(PDO $pdo): void
{
    try {
        ensurePasswordResetsTable($pdo);
    } catch (Throwable $error) {
        error_log('Password reset storage error: ' . $error->getMessage());
        respond(503, [
            'ok' => false,
            'message' => 'Password recovery is temporarily unavailable. Try again later.',
        ]);
    }
}

function ensureProductsCodeColumn(PDO $pdo): void
{
    if (!tableColumnExists($pdo, 'products', 'code')) {
        $pdo->exec("ALTER TABLE products ADD COLUMN code VARCHAR(20) NULL AFTER id");
    }

    if (!tableIndexExists($pdo, 'products', 'products_code_unique')) {
        $pdo->exec("CREATE UNIQUE INDEX products_code_unique ON products (code)");
    }
}

function ensureProductHelpInfoTable(PDO $pdo): void
{
    $pdo->exec(
        "CREATE TABLE IF NOT EXISTS product_help_info (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          product_code VARCHAR(20) NOT NULL,
          surface VARCHAR(190) NOT NULL DEFAULT '',
          headline VARCHAR(255) NOT NULL DEFAULT '',
          highlights JSON NULL,
          legacy_ids JSON NULL,
          how_to_use_image_url VARCHAR(500) NULL,
          how_to_use_image_alt VARCHAR(255) NULL,
          how_to_use_image_caption VARCHAR(255) NULL,
          how_to_use JSON NULL,
          safety_notes JSON NULL,
          is_published TINYINT(1) NOT NULL DEFAULT 0,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY product_help_info_product_code_unique (product_code),
          CONSTRAINT product_help_info_product_code_fk
            FOREIGN KEY (product_code) REFERENCES products (code) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci"
    );

    $columns = [
        'highlights' => "ALTER TABLE product_help_info ADD COLUMN highlights JSON NULL AFTER headline",
        'legacy_ids' => "ALTER TABLE product_help_info ADD COLUMN legacy_ids JSON NULL AFTER highlights",
        'how_to_use_image_alt' => "ALTER TABLE product_help_info ADD COLUMN how_to_use_image_alt VARCHAR(255) NULL AFTER how_to_use_image_url",
    ];

    foreach ($columns as $column => $sql) {
        if (!tableColumnExists($pdo, 'product_help_info', $column)) {
            $pdo->exec($sql);
        }
    }
}

function ensureDefaultContentSections(PDO $pdo): void
{
    $statement = $pdo->prepare(
        'INSERT IGNORE INTO content_sections (section_key, title, body_json, body_text)
         VALUES (:section_key, :title, :body_json, :body_text)'
    );
    $defaults = [
        [
            'homepage.hero',
            'Homepage Hero',
            json_encode([
                'headline' => 'Stone care and marble restoration',
                'subheadline' => 'Professional surface care for hotels, homes, and commercial spaces.',
            ]),
            'Stone care and marble restoration for hotels, homes, and commercial spaces.',
        ],
        [
            'homepage.hero.background',
            'Homepage Hero Background',
            json_encode(['imageUrl' => 'images/hero-marble-floor-stair.jpg']),
            'images/hero-marble-floor-stair.jpg',
        ],
        [
            'services.summary',
            'Services Summary',
            json_encode(['services' => ['Cleaning', 'Polishing', 'Sealing', 'Restoration']]),
            'Cleaning, polishing, sealing, restoration, and maintenance for marble, granite, terrazzo, and tile.',
        ],
        [
            'contact.quote',
            'Contact / Quote Info',
            json_encode(['phone' => '0917 824 1220', 'email' => 'contactus@technoshineph.com']),
            'For service quotes, call 0917 824 1220 or email contactus@technoshineph.com.',
        ],
    ];

    foreach ($defaults as [$sectionKey, $title, $bodyJson, $bodyText]) {
        $statement->execute([
            'section_key' => $sectionKey,
            'title' => $title,
            'body_json' => $bodyJson,
            'body_text' => $bodyText,
        ]);
    }
}

try {
    $pdo = db();
    ensureEmployeeOrgGroupColumn($pdo);
    migrateEmployeeHierarchy($pdo);
    if (tableExists($pdo, 'products')) {
        ensureProductsCodeColumn($pdo);
        ensureProductHelpInfoTable($pdo);
    }
    ensureDefaultContentSections($pdo);
    ensureSocialReelsTable($pdo);
    ensureGalleryImagesTable($pdo);
    ensureVisitorSessionsTable($pdo);
    ensureVisitorEventsTable($pdo);
    ensureTestimonialsTable($pdo);
    $action = (string)($_GET['action'] ?? '');
    $method = $_SERVER['REQUEST_METHOD'];

    if ($action === 'password-reset.request' && $method === 'POST') {
        requirePasswordResetStorage($pdo);
        $payload = body();
        $email = strtolower(trim((string)($payload['email'] ?? '')));
        if (strlen($email) > 254 || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            respond(400, ['ok' => false, 'message' => 'Enter a valid email address.']);
        }

        try {
            $mailConfig = smtpConfig();
        } catch (Throwable $error) {
            error_log('Password reset SMTP configuration error: ' . $error->getMessage());
            respond(503, [
                'ok' => false,
                'message' => 'Password reset email is not configured. Contact the site administrator.',
            ]);
        }

        $pdo->beginTransaction();
        try {
            $userStatement = $pdo->prepare(
                'SELECT id, email FROM users WHERE email = :email LIMIT 1 FOR UPDATE'
            );
            $userStatement->execute(['email' => $email]);
            $user = $userStatement->fetch();

            if (!$user) {
                $pdo->commit();
                respond(202, [
                    'ok' => true,
                    'message' => 'If an account exists for this email, a verification code has been requested.',
                ]);
            }

            $rateLimit = $pdo->prepare(
                'SELECT COUNT(*) AS requests_in_window,
                        COALESCE(SUM(created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 MINUTE)), 0) AS requests_last_minute
                 FROM password_resets
                 WHERE user_id = :user_id
                   AND created_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 15 MINUTE)'
            );
            $rateLimit->execute(['user_id' => $user['id']]);
            $requestCounts = $rateLimit->fetch();

            if (
                (int)$requestCounts['requests_in_window'] >= 3 ||
                (int)$requestCounts['requests_last_minute'] >= 1
            ) {
                $pdo->commit();
                respond(202, [
                    'ok' => true,
                    'message' => 'If an account exists for this email, a verification code has been requested.',
                ]);
            }

            $otp = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
            $otpHash = password_hash($otp, PASSWORD_DEFAULT);
            if ($otpHash === false) {
                throw new RuntimeException('Could not securely hash the password reset code.');
            }

            $invalidate = $pdo->prepare(
                'UPDATE password_resets
                 SET used_at = COALESCE(used_at, UTC_TIMESTAMP()),
                     reset_token_hash = NULL,
                     reset_expires_at = NULL
                 WHERE user_id = :user_id AND used_at IS NULL'
            );
            $invalidate->execute(['user_id' => $user['id']]);

            $insert = $pdo->prepare(
                'INSERT INTO password_resets (user_id, otp_hash, otp_expires_at, created_at)
                 VALUES (:user_id, :otp_hash, DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE), UTC_TIMESTAMP())'
            );
            $insert->execute([
                'user_id' => $user['id'],
                'otp_hash' => $otpHash,
            ]);
            $resetId = (int)$pdo->lastInsertId();
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('Password reset request failed: ' . $error->getMessage());
            respond(503, [
                'ok' => false,
                'message' => 'Unable to process the password reset request right now.',
            ]);
        }

        try {
            smtpSendPasswordResetCode($mailConfig, (string)$user['email'], $otp);
        } catch (Throwable $error) {
            error_log('Password reset OTP email delivery failed: ' . $error->getMessage());
            try {
                $invalidate = $pdo->prepare(
                    'UPDATE password_resets SET used_at = UTC_TIMESTAMP() WHERE id = :id AND used_at IS NULL'
                );
                $invalidate->execute(['id' => $resetId]);
            } catch (Throwable $invalidateError) {
                error_log('Undelivered password reset code could not be invalidated: ' . $invalidateError->getMessage());
                respond(503, [
                    'ok' => false,
                    'message' => 'Unable to process the password reset request right now.',
                ]);
            }
            respond(502, [
                'ok' => false,
                'message' => 'The verification email could not be sent. Please check the SMTP server configuration and try again.',
            ]);
        }

        respond(202, [
            'ok' => true,
            'message' => 'If an account exists for this email, a verification code has been requested.',
        ]);
    }

    if ($action === 'password-reset.verify' && $method === 'POST') {
        requirePasswordResetStorage($pdo);
        $payload = body();
        $email = strtolower(trim((string)($payload['email'] ?? '')));
        $otp = trim((string)($payload['otp'] ?? ''));
        if (
            strlen($email) > 254 ||
            filter_var($email, FILTER_VALIDATE_EMAIL) === false ||
            preg_match('/^\d{6}$/D', $otp) !== 1
        ) {
            respond(400, ['ok' => false, 'message' => 'Invalid or expired verification code.']);
        }

        $pdo->beginTransaction();
        try {
            $statement = $pdo->prepare(
                'SELECT password_resets.id, password_resets.otp_hash, password_resets.otp_expires_at,
                        password_resets.otp_attempts
                 FROM password_resets
                 INNER JOIN users ON users.id = password_resets.user_id
                 WHERE users.email = :email
                   AND password_resets.used_at IS NULL
                   AND password_resets.otp_verified_at IS NULL
                 ORDER BY password_resets.created_at DESC
                 LIMIT 1
                 FOR UPDATE'
            );
            $statement->execute(['email' => $email]);
            $reset = $statement->fetch();

            if (!$reset) {
                $pdo->commit();
                respond(400, ['ok' => false, 'message' => 'Invalid or expired verification code.']);
            }

            $otpExpiry = new DateTimeImmutable((string)$reset['otp_expires_at'], new DateTimeZone('UTC'));
            if ($otpExpiry <= new DateTimeImmutable('now', new DateTimeZone('UTC'))) {
                $expire = $pdo->prepare(
                    'UPDATE password_resets SET used_at = UTC_TIMESTAMP() WHERE id = :id'
                );
                $expire->execute(['id' => $reset['id']]);
                $pdo->commit();
                respond(400, ['ok' => false, 'message' => 'Invalid or expired verification code.']);
            }

            if ((int)$reset['otp_attempts'] >= 5) {
                $expire = $pdo->prepare(
                    'UPDATE password_resets SET used_at = UTC_TIMESTAMP() WHERE id = :id'
                );
                $expire->execute(['id' => $reset['id']]);
                $pdo->commit();
                respond(400, ['ok' => false, 'message' => 'Invalid or expired verification code.']);
            }

            if (!password_verify($otp, (string)$reset['otp_hash'])) {
                $attempts = (int)$reset['otp_attempts'] + 1;
                $updateAttempts = $pdo->prepare(
                    'UPDATE password_resets
                     SET otp_attempts = :attempts,
                         used_at = :used_at
                     WHERE id = :id'
                );
                $updateAttempts->execute([
                    'attempts' => $attempts,
                    'used_at' => $attempts >= 5 ? gmdate('Y-m-d H:i:s') : null,
                    'id' => $reset['id'],
                ]);
                $pdo->commit();
                respond(400, ['ok' => false, 'message' => 'Invalid or expired verification code.']);
            }

            $resetAuthorization = bin2hex(random_bytes(32));
            $authorize = $pdo->prepare(
                'UPDATE password_resets
                 SET otp_verified_at = UTC_TIMESTAMP(),
                     reset_token_hash = :reset_token_hash,
                     reset_expires_at = DATE_ADD(UTC_TIMESTAMP(), INTERVAL 10 MINUTE)
                 WHERE id = :id'
            );
            $authorize->execute([
                'reset_token_hash' => hash('sha256', $resetAuthorization),
                'id' => $reset['id'],
            ]);
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('Password reset verification failed: ' . $error->getMessage());
            respond(503, [
                'ok' => false,
                'message' => 'Unable to verify the code right now. Try again later.',
            ]);
        }

        respond(200, [
            'ok' => true,
            'resetAuthorization' => $resetAuthorization,
        ]);
    }

    if ($action === 'password-reset.update' && $method === 'POST') {
        requirePasswordResetStorage($pdo);
        $payload = body();
        $resetAuthorization = (string)($payload['resetAuthorization'] ?? '');
        $newPassword = (string)($payload['newPassword'] ?? '');
        $confirmPassword = (string)($payload['confirmPassword'] ?? '');
        $hasStrongPassword = (
            strlen($newPassword) >= 12 &&
            strlen($newPassword) <= 72 &&
            preg_match('/[a-z]/', $newPassword) === 1 &&
            preg_match('/[A-Z]/', $newPassword) === 1 &&
            preg_match('/\d/', $newPassword) === 1 &&
            preg_match('/[^A-Za-z0-9]/', $newPassword) === 1
        );

        if (
            preg_match('/^[a-f0-9]{64}$/D', $resetAuthorization) !== 1 ||
            !$hasStrongPassword ||
            !hash_equals($newPassword, $confirmPassword)
        ) {
            respond(400, [
                'ok' => false,
                'message' => 'The reset authorization or password is invalid.',
            ]);
        }

        $passwordHash = password_hash($newPassword, PASSWORD_DEFAULT);
        if ($passwordHash === false) {
            respond(500, ['ok' => false, 'message' => 'Could not securely update the password.']);
        }

        $pdo->beginTransaction();
        try {
            $statement = $pdo->prepare(
                'SELECT id, user_id
                 FROM password_resets
                 WHERE reset_token_hash = :reset_token_hash
                   AND reset_expires_at > UTC_TIMESTAMP()
                   AND otp_verified_at IS NOT NULL
                   AND used_at IS NULL
                 LIMIT 1
                 FOR UPDATE'
            );
            $statement->execute(['reset_token_hash' => hash('sha256', $resetAuthorization)]);
            $reset = $statement->fetch();

            if (!$reset) {
                $pdo->rollBack();
                respond(400, [
                    'ok' => false,
                    'message' => 'The reset authorization is invalid or expired.',
                ]);
            }

            $updateUser = $pdo->prepare('UPDATE users SET password_hash = :password_hash WHERE id = :user_id');
            $updateUser->execute([
                'password_hash' => $passwordHash,
                'user_id' => $reset['user_id'],
            ]);
            if ($updateUser->rowCount() !== 1) {
                throw new RuntimeException('The password reset account could not be updated.');
            }

            $invalidate = $pdo->prepare(
                "UPDATE password_resets
                 SET used_at = UTC_TIMESTAMP(),
                     otp_hash = '',
                     reset_token_hash = NULL,
                     reset_expires_at = NULL
                 WHERE user_id = :user_id AND used_at IS NULL"
            );
            $invalidate->execute(['user_id' => $reset['user_id']]);

            $deleteSessions = $pdo->prepare('DELETE FROM sessions WHERE user_id = :user_id');
            $deleteSessions->execute(['user_id' => $reset['user_id']]);
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            error_log('Password reset update failed: ' . $error->getMessage());
            respond(503, [
                'ok' => false,
                'message' => 'Unable to update the password right now. Try again later.',
            ]);
        }

        clearSessionCookie();
        respond(200, [
            'ok' => true,
            'message' => 'Password successfully updated!',
        ]);
    }

    if ($action === 'login' && $method === 'POST') {
        $payload = body();
        $email = strtolower(trim((string)($payload['email'] ?? '')));
        $password = (string)($payload['password'] ?? '');
        $remember = (bool)($payload['remember'] ?? false);

        $statement = $pdo->prepare('SELECT id, email, password_hash, role FROM users WHERE email = :email LIMIT 1');
        $statement->execute(['email' => $email]);
        $user = $statement->fetch();

        if (!$user || !password_verify($password, (string)$user['password_hash'])) {
            respond(401, ['ok' => false, 'message' => 'Invalid admin email or password.']);
        }

        $token = bin2hex(random_bytes(32));
        $expiryExpression = $remember
            ? 'DATE_ADD(UTC_TIMESTAMP(), INTERVAL 30 DAY)'
            : 'DATE_ADD(UTC_TIMESTAMP(), INTERVAL 8 HOUR)';

        $insert = $pdo->prepare(
            'INSERT INTO sessions (user_id, token_hash, remember_me, expires_at)
             VALUES (:user_id, :token_hash, :remember_me, ' . $expiryExpression . ')'
        );
        $insert->execute([
            'user_id' => $user['id'],
            'token_hash' => hash('sha256', $token),
            'remember_me' => $remember ? 1 : 0,
        ]);

        $sessionStatement = $pdo->prepare(
            'SELECT created_at, expires_at FROM sessions WHERE id = :id LIMIT 1'
        );
        $sessionStatement->execute(['id' => $pdo->lastInsertId()]);
        $session = $sessionStatement->fetch();
        if (!$session) {
            respond(500, ['ok' => false, 'message' => 'Session could not be created.']);
        }

        setSessionCookie($token, $remember);
        respond(200, [
            'ok' => true,
            'session' => [
                'email' => $user['email'],
                'role' => $user['role'],
                'remember' => $remember,
                'createdAt' => utcDateTime((string)$session['created_at']),
                'expiresAt' => utcDateTime((string)$session['expires_at']),
            ],
        ]);
    }

    if ($action === 'logout' && $method === 'POST') {
        $token = $_COOKIE[SESSION_COOKIE] ?? '';
        if (is_string($token) && $token !== '') {
            $delete = $pdo->prepare('DELETE FROM sessions WHERE token_hash = :token_hash');
            $delete->execute(['token_hash' => hash('sha256', $token)]);
        }

        clearSessionCookie();
        respond(200, ['ok' => true]);
    }

    if ($action === 'me' && $method === 'GET') {
        $user = currentUser($pdo);
        respond(200, [
            'ok' => true,
            'session' => $user ? [
                'email' => $user['email'],
                'role' => $user['role'],
                'remember' => (bool)$user['remember_me'],
                'createdAt' => utcDateTime((string)$user['created_at']),
                'expiresAt' => utcDateTime((string)$user['expires_at']),
            ] : null,
        ]);
    }

    if ($action === 'users' && $method === 'GET') {
        requireAdminOrSuperadmin($pdo);
        $rows = $pdo->query(
            'SELECT id, email, role, created_at FROM users ORDER BY email ASC'
        )->fetchAll();
        $users = array_map(
            static fn(array $row): array => [
                'id' => (string)$row['id'],
                'email' => (string)$row['email'],
                'role' => (string)$row['role'],
                'createdAt' => (string)$row['created_at'],
            ],
            $rows
        );
        respond(200, ['ok' => true, 'users' => $users]);
    }

    if ($action === 'visitors.track' && $method === 'POST') {
        $payload = body();
        $visitorId = sanitizeTrackingToken(trim((string)($payload['visitorId'] ?? '')));
        if ($visitorId === '') {
            $visitorId = bin2hex(random_bytes(16));
        }

        $visitId = sanitizeTrackingToken(trim((string)($payload['visitId'] ?? '')));
        if ($visitId === '') {
            $visitId = $visitorId;
        }

        $eventType = normalizeTrackingEventType((string)($payload['eventType'] ?? 'heartbeat'));
        $path = trim((string)($payload['path'] ?? '/'));
        if ($path === '') {
            $path = '/';
        }
        $path = substr($path, 0, 500);
        $userAgent = (string)($_SERVER['HTTP_USER_AGENT'] ?? '');
        $userAgentHash = $userAgent !== '' ? hash('sha256', $userAgent) : null;
        $deviceType = normalizeVisitorDeviceType((string)($payload['deviceType'] ?? ''), $userAgent);

        $pdo->exec("DELETE FROM visitor_sessions WHERE last_seen_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)");
        $statement = $pdo->prepare(
            'INSERT INTO visitor_sessions (visitor_id, last_path, user_agent_hash, last_seen_at)
             VALUES (:visitor_id, :last_path, :user_agent_hash, UTC_TIMESTAMP())
             ON DUPLICATE KEY UPDATE
              last_path = VALUES(last_path),
              user_agent_hash = VALUES(user_agent_hash),
              last_seen_at = UTC_TIMESTAMP()'
        );
        $statement->execute([
            'visitor_id' => $visitorId,
            'last_path' => $path,
            'user_agent_hash' => $userAgentHash,
        ]);

        if ($eventType === 'page_view') {
            $eventStatement = $pdo->prepare(
                'INSERT INTO visitor_events (visitor_id, visit_id, event_type, path, device_type, user_agent_hash)
                 VALUES (:visitor_id, :visit_id, :event_type, :path, :device_type, :user_agent_hash)'
            );
            $eventStatement->execute([
                'visitor_id' => $visitorId,
                'visit_id' => $visitId,
                'event_type' => $eventType,
                'path' => $path,
                'device_type' => $deviceType,
                'user_agent_hash' => $userAgentHash,
            ]);
        }

        $activeVisitors = (int)$pdo->query(
            "SELECT COUNT(*) FROM visitor_sessions WHERE last_seen_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 2 MINUTE)"
        )->fetchColumn();

        respond(200, [
            'ok' => true,
            'visitorId' => $visitorId,
            'visitId' => $visitId,
            'activeVisitors' => $activeVisitors,
        ]);
    }

    if (($action === 'help-products' || $action === 'help-products.public') && $method === 'GET') {
        if ($action === 'help-products') {
            requireUser($pdo);
        }

        $rows = $pdo->query(
            'SELECT
                product_help_info.*,
                products.code AS product_code,
                products.slug,
                products.brand,
                products.name,
                products.description
             FROM product_help_info
             INNER JOIN products ON products.code = product_help_info.product_code
             ORDER BY product_help_info.updated_at DESC, product_help_info.product_code ASC'
        )->fetchAll();

        $products = [];
        $hiddenProductIds = [];
        foreach ($rows as $row) {
            $record = helpProductFromRow($row);
            if ($action === 'help-products.public' && !$record['isPublished']) {
                $hiddenProductIds[] = (string)$record['productCode'];
                $hiddenProductIds[] = (string)$record['slug'];
                foreach ($record['legacyIds'] as $legacyId) {
                    $hiddenProductIds[] = (string)$legacyId;
                }
                continue;
            }

            $products[] = $record;
        }

        respond(200, [
            'ok' => true,
            'products' => $products,
            'hiddenProductIds' => $action === 'help-products.public' ? array_values(array_unique(array_filter($hiddenProductIds))) : [],
        ]);
    }

    if ($action === 'help-products.save' && $method === 'POST') {
        requireUser($pdo);
        $product = body();
        $productCode = strtoupper(trim((string)($product['productCode'] ?? '')));
        $originalProductCode = strtoupper(trim((string)($product['originalProductCode'] ?? '')));
        $name = trim((string)($product['name'] ?? ''));
        $brand = trim((string)($product['brand'] ?? 'TECHNOSHINE')) ?: 'TECHNOSHINE';
        $slug = trim((string)($product['slug'] ?? ''));
        if ($slug === '') {
            $slug = strtolower(trim(preg_replace('/[^a-z0-9]+/i', '-', $name !== '' ? $name : $productCode), '-'));
        }

        if ($productCode === '' || $name === '' || $slug === '') {
            respond(400, ['ok' => false, 'message' => 'Help product needs a product code, slug, and name.']);
        }

        $pdo->beginTransaction();

        if ($originalProductCode !== '' && $originalProductCode !== $productCode) {
            $deleteOld = $pdo->prepare('DELETE FROM product_help_info WHERE product_code = :product_code');
            $deleteOld->execute(['product_code' => $originalProductCode]);
        }

        $productStatement = $pdo->prepare(
            'INSERT INTO products
              (code, slug, name, brand, category, size, usage_short, use_for, price, stock, badge, image_url, shopee_url, description, how_to_use, visual, is_published)
             VALUES
              (:code, :slug, :name, :brand, :category, :size, :usage_short, :use_for, 0, 0, NULL, NULL, NULL, :description, :how_to_use, :visual, 0)
             ON DUPLICATE KEY UPDATE
              slug = VALUES(slug),
              name = VALUES(name),
              brand = VALUES(brand),
              usage_short = VALUES(usage_short),
              description = VALUES(description),
              how_to_use = VALUES(how_to_use),
              visual = VALUES(visual),
              updated_at = CURRENT_TIMESTAMP'
        );
        $productStatement->execute([
            'code' => $productCode,
            'slug' => $slug,
            'name' => $name,
            'brand' => $brand,
            'category' => 'Professional Care',
            'size' => '5L',
            'usage_short' => trim((string)($product['headline'] ?? '')),
            'use_for' => json_encode(['Floors']),
            'description' => trim((string)($product['description'] ?? '')),
            'how_to_use' => json_encode(cleanStringArray($product['howToUse'] ?? [])),
            'visual' => json_encode(['accent' => '#FF6B00', 'surface' => '#FFF8F2', 'label' => $productCode]),
        ]);

        $image = is_array($product['howToUseImage'] ?? null) ? $product['howToUseImage'] : [];
        $helpStatement = $pdo->prepare(
            'INSERT INTO product_help_info
              (product_code, surface, headline, highlights, legacy_ids, how_to_use_image_url, how_to_use_image_alt, how_to_use_image_caption, how_to_use, safety_notes, is_published)
             VALUES
              (:product_code, :surface, :headline, :highlights, :legacy_ids, :how_to_use_image_url, :how_to_use_image_alt, :how_to_use_image_caption, :how_to_use, :safety_notes, :is_published)
             ON DUPLICATE KEY UPDATE
              surface = VALUES(surface),
              headline = VALUES(headline),
              highlights = VALUES(highlights),
              legacy_ids = VALUES(legacy_ids),
              how_to_use_image_url = VALUES(how_to_use_image_url),
              how_to_use_image_alt = VALUES(how_to_use_image_alt),
              how_to_use_image_caption = VALUES(how_to_use_image_caption),
              how_to_use = VALUES(how_to_use),
              safety_notes = VALUES(safety_notes),
              is_published = VALUES(is_published),
              updated_at = CURRENT_TIMESTAMP'
        );
        $helpStatement->execute([
            'product_code' => $productCode,
            'surface' => trim((string)($product['surface'] ?? '')),
            'headline' => trim((string)($product['headline'] ?? '')),
            'highlights' => json_encode(cleanHighlightsArray($product['highlights'] ?? [])),
            'legacy_ids' => json_encode(cleanStringArray($product['legacyIds'] ?? [])),
            'how_to_use_image_url' => trim((string)($image['src'] ?? '')) ?: null,
            'how_to_use_image_alt' => trim((string)($image['alt'] ?? '')) ?: null,
            'how_to_use_image_caption' => trim((string)($image['caption'] ?? '')) ?: null,
            'how_to_use' => json_encode(cleanStringArray($product['howToUse'] ?? [])),
            'safety_notes' => json_encode(cleanStringArray($product['safetyNotes'] ?? [])),
            'is_published' => !empty($product['isPublished']) ? 1 : 0,
        ]);

        $pdo->commit();
        respond(200, ['ok' => true]);
    }

    if ($action === 'help-products.delete' && $method === 'POST') {
        requireUser($pdo);
        $payload = body();
        $productCode = strtoupper(trim((string)($payload['productCode'] ?? '')));
        if ($productCode === '') {
            respond(400, ['ok' => false, 'message' => 'Product code is required.']);
        }

        $statement = $pdo->prepare('DELETE FROM product_help_info WHERE product_code = :product_code');
        $statement->execute(['product_code' => $productCode]);
        respond(200, ['ok' => true]);
    }

    if ($action === 'employees' && $method === 'GET') {
        requireUser($pdo);
        $rows = $pdo->query(
            "SELECT * FROM employees
             ORDER BY FIELD(org_group, 'board', 'leadership', 'dept', 'staff'), department ASC, name ASC"
        )->fetchAll();
        respond(200, ['ok' => true, 'employees' => array_map('employeeFromRow', $rows)]);
    }

    if ($action === 'employees.public' && $method === 'GET') {
        $rows = $pdo->query(
            "SELECT * FROM employees
             WHERE status = 'active'
               AND deleted_at IS NULL
             ORDER BY FIELD(org_group, 'board', 'leadership', 'dept', 'staff'), department ASC, name ASC"
        )->fetchAll();
        respond(200, ['ok' => true, 'employees' => array_map('employeeFromRow', $rows)]);
    }

    if ($action === 'employees.save' && $method === 'POST') {
        requireUser($pdo);
        $employee = body();
        $orgGroup = (string)($employee['orgGroup'] ?? 'staff');
        if (!in_array($orgGroup, ['board', 'leadership', 'dept', 'staff'], true)) {
            $orgGroup = 'staff';
        }
        $deletedAt = ($employee['deletedAt'] ?? '') ?: null;
        $isPublished = array_key_exists('isPublished', $employee)
            ? !empty($employee['isPublished'])
            : $deletedAt === null;

        $statement = $pdo->prepare(
            'INSERT INTO employees
              (employee_id, name, position, department, org_group, reports_to_employee_id, photo_url, status, deleted_at)
             VALUES
              (:employee_id, :name, :position, :department, :org_group, :reports_to_employee_id, :photo_url, :status, :deleted_at)
             ON DUPLICATE KEY UPDATE
              name = VALUES(name),
              position = VALUES(position),
              department = VALUES(department),
              org_group = VALUES(org_group),
              reports_to_employee_id = VALUES(reports_to_employee_id),
              photo_url = VALUES(photo_url),
              status = VALUES(status),
              deleted_at = VALUES(deleted_at),
              updated_at = CURRENT_TIMESTAMP'
        );
        $statement->execute([
            'employee_id' => trim((string)$employee['employeeId']),
            'name' => trim((string)$employee['name']),
            'position' => trim((string)$employee['position']),
            'department' => trim((string)$employee['department']),
            'org_group' => $orgGroup,
            'reports_to_employee_id' => ($employee['reportsTo'] ?? '') ?: null,
            'photo_url' => ($employee['photoUrl'] ?? '') ?: null,
            'status' => $deletedAt === null && $isPublished ? 'active' : 'inactive',
            'deleted_at' => $deletedAt,
        ]);
        respond(200, ['ok' => true]);
    }

    if ($action === 'employees.delete' && $method === 'POST') {
        requireUser($pdo);
        $payload = body();
        $statement = $pdo->prepare(
            'UPDATE employees
             SET status = "inactive", deleted_at = NOW()
             WHERE id = :id OR employee_id = :employee_id'
        );
        $statement->execute([
            'id' => (int)($payload['id'] ?? 0),
            'employee_id' => trim((string)($payload['employeeId'] ?? '')),
        ]);
        respond(200, ['ok' => true]);
    }

    if (($action === 'content.public' || $action === 'content') && $method === 'GET') {
        if ($action === 'content') {
            requireUser($pdo);
        }
        $rows = $pdo->query('SELECT * FROM content_sections ORDER BY section_key ASC')->fetchAll();
        respond(200, ['ok' => true, 'sections' => array_map('contentFromRow', $rows)]);
    }

    if ($action === 'content.save' && $method === 'POST') {
        requireUser($pdo);
        $payload = body();
        $sections = is_array($payload['sections'] ?? null) ? $payload['sections'] : [];
        $statement = $pdo->prepare(
            'INSERT INTO content_sections (section_key, title, body_text, body_json)
             VALUES (:section_key, :title, :body_text, :body_json)
             ON DUPLICATE KEY UPDATE
              title = VALUES(title),
              body_text = VALUES(body_text),
              body_json = VALUES(body_json),
              updated_at = CURRENT_TIMESTAMP'
        );

        foreach ($sections as $section) {
            $statement->execute([
                'section_key' => (string)$section['key'],
                'title' => (string)$section['title'],
                'body_text' => (string)$section['body'],
                'body_json' => json_encode(['body' => (string)$section['body']]),
            ]);
        }
        respond(200, ['ok' => true]);
    }

    if ($action === 'content.upload-image' && $method === 'POST') {
        requireUser($pdo);

        $file = $_FILES['image'] ?? null;
        if (!is_array($file)) {
            respond(400, ['ok' => false, 'message' => 'Choose an image to upload.']);
        }

        $uploadError = (int)($file['error'] ?? UPLOAD_ERR_NO_FILE);
        if ($uploadError !== UPLOAD_ERR_OK) {
            respond(400, ['ok' => false, 'message' => uploadErrorMessage($uploadError)]);
        }

        $fileSize = (int)($file['size'] ?? 0);
        if ($fileSize <= 0) {
            respond(400, ['ok' => false, 'message' => 'Uploaded image is empty.']);
        }
        if ($fileSize > MAX_IMAGE_UPLOAD_BYTES) {
            respond(413, ['ok' => false, 'message' => 'Uploaded image must be 50MB or smaller before optimization.']);
        }

        $temporaryPath = (string)($file['tmp_name'] ?? '');
        if ($temporaryPath === '' || !is_uploaded_file($temporaryPath)) {
            respond(400, ['ok' => false, 'message' => 'Uploaded image could not be verified.']);
        }

        $mimeType = (new finfo(FILEINFO_MIME_TYPE))->file($temporaryPath) ?: '';
        $allowedTypes = [
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
        ];

        if (!isset($allowedTypes[$mimeType])) {
            respond(415, ['ok' => false, 'message' => 'Only JPG, PNG, and WEBP images are allowed.']);
        }

        $contentKey = uploadSafeSegment((string)($_POST['contentKey'] ?? 'content'));
        $fileBaseName = $contentKey . '-' . date('YmdHis') . '-' . bin2hex(random_bytes(3));
        $fileName = $fileBaseName . '.jpg';
        $siteRoot = dirname(__DIR__);
        $uploadDirectory = $siteRoot . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'content';

        if (!is_dir($uploadDirectory) && !mkdir($uploadDirectory, 0755, true) && !is_dir($uploadDirectory)) {
            respond(500, ['ok' => false, 'message' => 'Upload directory could not be created.']);
        }

        $targetPath = $uploadDirectory . DIRECTORY_SEPARATOR . $fileName;
        try {
            $optimizedPath = createOptimizedUpload($temporaryPath, $mimeType, $targetPath);
            $optimizedSize = moveOptimizedUpload($optimizedPath, $targetPath);
        } catch (Throwable $error) {
            respond(500, ['ok' => false, 'message' => $error->getMessage()]);
        }

        respond(200, [
            'ok' => true,
            'url' => 'uploads/content/' . $fileName,
            'optimizedBytes' => $optimizedSize,
        ]);
    }

    if ($action === 'reels' && $method === 'GET') {
        requireUser($pdo);
        $rows = $pdo->query(
            'SELECT * FROM social_reels
             ORDER BY sort_order ASC, updated_at DESC, id ASC'
        )->fetchAll();
        respond(200, ['ok' => true, 'reels' => array_map('socialReelFromRow', $rows)]);
    }

    if ($action === 'reels.public' && $method === 'GET') {
        $rows = $pdo->query(
            'SELECT * FROM social_reels
             WHERE is_published = 1
             ORDER BY sort_order ASC, updated_at DESC, id ASC'
        )->fetchAll();
        respond(200, ['ok' => true, 'reels' => array_map('socialReelFromRow', $rows)]);
    }

    if ($action === 'reels.save' && $method === 'POST') {
        requireUser($pdo);
        $payload = body();
        $reels = is_array($payload['reels'] ?? null) ? $payload['reels'] : [];

        $statement = $pdo->prepare(
            'INSERT INTO social_reels (id, title, href, sort_order, is_published)
             VALUES (:id, :title, :href, :sort_order, :is_published)'
        );

        $pdo->beginTransaction();
        $pdo->exec('DELETE FROM social_reels');

        $sortOrder = 1;
        foreach ($reels as $reel) {
            $id = trim((string)($reel['id'] ?? ''));
            $title = trim((string)($reel['title'] ?? ''));
            $href = trim((string)($reel['href'] ?? ''));

            if ($id === '' || $title === '' || $href === '') {
                continue;
            }

            $statement->execute([
                'id' => $id,
                'title' => $title,
                'href' => $href,
                'sort_order' => max(1, (int)($reel['sortOrder'] ?? $sortOrder)),
                'is_published' => !empty($reel['isPublished']) ? 1 : 0,
            ]);
            $sortOrder++;
        }

        $pdo->commit();
        respond(200, ['ok' => true]);
    }

    if ($action === 'testimonials' && $method === 'GET') {
        requireUser($pdo);
        $rows = $pdo->query(
            'SELECT * FROM testimonials
             ORDER BY sort_order ASC, updated_at DESC, id ASC'
        )->fetchAll();
        respond(200, ['ok' => true, 'testimonials' => array_map('testimonialFromRow', $rows)]);
    }

    if ($action === 'testimonials.public' && $method === 'GET') {
        $rows = $pdo->query(
            'SELECT * FROM testimonials
             WHERE is_published = 1
             ORDER BY sort_order ASC, updated_at DESC, id ASC'
        )->fetchAll();
        respond(200, ['ok' => true, 'testimonials' => array_map('testimonialFromRow', $rows)]);
    }

    if ($action === 'testimonials.save' && $method === 'POST') {
        requireUser($pdo);
        $testimonial = body();
        $id = uploadSafeSegment((string)($testimonial['id'] ?? ''));
        $quote = trim((string)($testimonial['quote'] ?? ''));
        $clientName = trim((string)($testimonial['clientName'] ?? ''));
        $rating = min(5, max(1, (int)($testimonial['rating'] ?? 5)));

        if ($id === '' || $quote === '' || $clientName === '') {
            respond(400, ['ok' => false, 'message' => 'Testimonial needs an ID, quote, and client name.']);
        }

        $statement = $pdo->prepare(
            'INSERT INTO testimonials (id, quote_text, client_name, rating, sort_order, is_published)
             VALUES (:id, :quote_text, :client_name, :rating, :sort_order, :is_published)
             ON DUPLICATE KEY UPDATE
              quote_text = VALUES(quote_text),
              client_name = VALUES(client_name),
              rating = VALUES(rating),
              sort_order = VALUES(sort_order),
              is_published = VALUES(is_published),
              updated_at = CURRENT_TIMESTAMP'
        );
        $statement->execute([
            'id' => $id,
            'quote_text' => $quote,
            'client_name' => $clientName,
            'rating' => $rating,
            'sort_order' => max(1, (int)($testimonial['sortOrder'] ?? 1)),
            'is_published' => !empty($testimonial['isPublished']) ? 1 : 0,
        ]);

        respond(200, ['ok' => true]);
    }

    if ($action === 'testimonials.delete' && $method === 'POST') {
        requireUser($pdo);
        $payload = body();
        $id = trim((string)($payload['id'] ?? ''));
        if ($id === '') {
            respond(400, ['ok' => false, 'message' => 'Testimonial ID is required.']);
        }

        $statement = $pdo->prepare('DELETE FROM testimonials WHERE id = :id');
        $statement->execute(['id' => $id]);
        respond(200, ['ok' => true]);
    }

    if ($action === 'gallery' && $method === 'GET') {
        requireUser($pdo);
        $rows = $pdo->query(
            'SELECT * FROM gallery_images
             ORDER BY sort_order ASC, updated_at DESC, id ASC'
        )->fetchAll();
        respond(200, ['ok' => true, 'images' => array_map('galleryImageFromRow', $rows)]);
    }

    if ($action === 'gallery.public' && $method === 'GET') {
        $rows = $pdo->query(
            'SELECT * FROM gallery_images
             WHERE is_published = 1
             ORDER BY sort_order ASC, updated_at DESC, id ASC'
        )->fetchAll();
        respond(200, ['ok' => true, 'images' => array_map('galleryImageFromRow', $rows)]);
    }

    if ($action === 'gallery.save' && $method === 'POST') {
        requireUser($pdo);
        $image = body();
        $id = uploadSafeSegment((string)($image['id'] ?? ''));
        $title = trim((string)($image['title'] ?? ''));
        $imageUrl = trim((string)($image['imageUrl'] ?? ''));

        if ($id === '' || $title === '' || $imageUrl === '') {
            respond(400, ['ok' => false, 'message' => 'Gallery image needs an ID, title, and image file.']);
        }

        $statement = $pdo->prepare(
            'INSERT INTO gallery_images
              (id, title, location, image_url, alt_text, sort_order, is_featured, is_hero, is_published)
             VALUES
              (:id, :title, :location, :image_url, :alt_text, :sort_order, :is_featured, :is_hero, :is_published)
             ON DUPLICATE KEY UPDATE
              title = VALUES(title),
              location = VALUES(location),
              image_url = VALUES(image_url),
              alt_text = VALUES(alt_text),
              sort_order = VALUES(sort_order),
              is_featured = VALUES(is_featured),
              is_hero = VALUES(is_hero),
              is_published = VALUES(is_published),
              updated_at = CURRENT_TIMESTAMP'
        );
        $statement->execute([
            'id' => $id,
            'title' => $title,
            'location' => trim((string)($image['location'] ?? '')),
            'image_url' => $imageUrl,
            'alt_text' => trim((string)($image['altText'] ?? $title)),
            'sort_order' => max(1, (int)($image['sortOrder'] ?? 1)),
            'is_featured' => !empty($image['isFeatured']) ? 1 : 0,
            'is_hero' => !empty($image['isHero']) ? 1 : 0,
            'is_published' => !empty($image['isPublished']) ? 1 : 0,
        ]);
        respond(200, ['ok' => true]);
    }

    if ($action === 'gallery.delete' && $method === 'POST') {
        requireUser($pdo);
        $payload = body();
        $id = trim((string)($payload['id'] ?? ''));
        if ($id === '') {
            respond(400, ['ok' => false, 'message' => 'Gallery image ID is required.']);
        }

        $select = $pdo->prepare('SELECT image_url FROM gallery_images WHERE id = :id LIMIT 1');
        $select->execute(['id' => $id]);
        $imageUrl = $select->fetchColumn();

        $statement = $pdo->prepare('DELETE FROM gallery_images WHERE id = :id');
        $statement->execute(['id' => $id]);

        if (is_string($imageUrl) && $imageUrl !== '') {
            deleteManagedGalleryImage(dirname(__DIR__), $imageUrl);
        }

        respond(200, ['ok' => true]);
    }

    if ($action === 'gallery.upload-image' && $method === 'POST') {
        requireUser($pdo);

        $file = $_FILES['image'] ?? null;
        if (!is_array($file)) {
            respond(400, ['ok' => false, 'message' => 'Choose an image to upload.']);
        }

        $uploadError = (int)($file['error'] ?? UPLOAD_ERR_NO_FILE);
        if ($uploadError !== UPLOAD_ERR_OK) {
            respond(400, ['ok' => false, 'message' => uploadErrorMessage($uploadError)]);
        }

        $fileSize = (int)($file['size'] ?? 0);
        if ($fileSize <= 0) {
            respond(400, ['ok' => false, 'message' => 'Uploaded image is empty.']);
        }
        if ($fileSize > MAX_IMAGE_UPLOAD_BYTES) {
            respond(413, ['ok' => false, 'message' => 'Uploaded image must be 50MB or smaller before optimization.']);
        }

        $temporaryPath = (string)($file['tmp_name'] ?? '');
        if ($temporaryPath === '' || !is_uploaded_file($temporaryPath)) {
            respond(400, ['ok' => false, 'message' => 'Uploaded image could not be verified.']);
        }

        $mimeType = (new finfo(FILEINFO_MIME_TYPE))->file($temporaryPath) ?: '';
        $allowedTypes = [
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
        ];

        if (!isset($allowedTypes[$mimeType])) {
            respond(415, ['ok' => false, 'message' => 'Only JPG, PNG, and WEBP images are allowed.']);
        }

        $galleryId = uploadSafeSegment((string)($_POST['galleryId'] ?? 'gallery'));
        $fileBaseName = $galleryId . '-' . date('YmdHis') . '-' . bin2hex(random_bytes(3));
        $fileName = $fileBaseName . '.jpg';
        $siteRoot = dirname(__DIR__);
        $uploadDirectory = $siteRoot . DIRECTORY_SEPARATOR . 'uploads' . DIRECTORY_SEPARATOR . 'gallery';

        if (!is_dir($uploadDirectory) && !mkdir($uploadDirectory, 0755, true) && !is_dir($uploadDirectory)) {
            respond(500, ['ok' => false, 'message' => 'Upload directory could not be created.']);
        }

        $targetPath = $uploadDirectory . DIRECTORY_SEPARATOR . $fileName;
        try {
            $optimizedPath = createOptimizedUpload($temporaryPath, $mimeType, $targetPath);
            $optimizedSize = moveOptimizedUpload($optimizedPath, $targetPath);
            deleteManagedGalleryImage($siteRoot, (string)($_POST['previousImageUrl'] ?? ''));
        } catch (Throwable $error) {
            respond(500, ['ok' => false, 'message' => $error->getMessage()]);
        }

        respond(200, [
            'ok' => true,
            'url' => 'uploads/gallery/' . $fileName,
            'optimizedBytes' => $optimizedSize,
        ]);
    }

    if ($action === 'services' && $method === 'GET') {
        $pages = $pdo->query(
            "SELECT * FROM service_pages
             ORDER BY FIELD(slug, 'tiles', 'marble-polishing', 'crack-chip-repair', 'stone-restoration', 'sealing-protection', 'granite-care', 'terrazzo-polishing'), title ASC"
        )->fetchAll();
        $imageRows = $pdo->query(
            'SELECT * FROM service_images ORDER BY service_slug ASC, sort_order ASC, id ASC'
        )->fetchAll();
        $imagesByService = [];

        foreach ($imageRows as $imageRow) {
            $serviceSlug = (string)$imageRow['service_slug'];
            if (!isset($imagesByService[$serviceSlug])) {
                $imagesByService[$serviceSlug] = [];
            }
            $imagesByService[$serviceSlug][] = serviceImageFromRow($imageRow);
        }

        $services = array_map(
            fn(array $page) => servicePageFromRow($page, $imagesByService[(string)$page['slug']] ?? []),
            $pages
        );

        respond(200, ['ok' => true, 'services' => $services]);
    }

    if ($action === 'services.save' && $method === 'POST') {
        requireUser($pdo);
        $payload = body();
        $services = is_array($payload['services'] ?? null) ? $payload['services'] : [];

        $pageStatement = $pdo->prepare(
            'INSERT INTO service_pages (slug, title, summary, hero_image_url)
             VALUES (:slug, :title, :summary, :hero_image_url)
             ON DUPLICATE KEY UPDATE
              title = VALUES(title),
              summary = VALUES(summary),
              hero_image_url = VALUES(hero_image_url),
              updated_at = CURRENT_TIMESTAMP'
        );
        $deleteImagesStatement = $pdo->prepare('DELETE FROM service_images WHERE service_slug = :service_slug');
        $imageStatement = $pdo->prepare(
            'INSERT INTO service_images (service_slug, image_url, alt_text, caption, sort_order)
             VALUES (:service_slug, :image_url, :alt_text, :caption, :sort_order)'
        );

        $pdo->beginTransaction();
        foreach ($services as $service) {
            $slug = trim((string)($service['slug'] ?? ''));
            if ($slug === '') {
                continue;
            }

            $pageStatement->execute([
                'slug' => $slug,
                'title' => trim((string)($service['title'] ?? '')),
                'summary' => trim((string)($service['summary'] ?? '')),
                'hero_image_url' => trim((string)($service['heroImageUrl'] ?? '')),
            ]);

            $deleteImagesStatement->execute(['service_slug' => $slug]);
            $images = is_array($service['images'] ?? null) ? $service['images'] : [];
            $sortOrder = 1;

            foreach ($images as $image) {
                $imageUrl = trim((string)($image['imageUrl'] ?? ''));
                if ($imageUrl === '') {
                    continue;
                }

                $imageStatement->execute([
                    'service_slug' => $slug,
                    'image_url' => $imageUrl,
                    'alt_text' => trim((string)($image['altText'] ?? '')),
                    'caption' => trim((string)($image['caption'] ?? '')),
                    'sort_order' => $sortOrder,
                ]);
                $sortOrder++;
            }
        }
        $pdo->commit();

        respond(200, ['ok' => true]);
    }

    if ($action === 'services.upload-image' && $method === 'POST') {
        requireUser($pdo);

        $file = $_FILES['image'] ?? null;
        if (!is_array($file)) {
            respond(400, ['ok' => false, 'message' => 'Choose an image to upload.']);
        }

        $uploadError = (int)($file['error'] ?? UPLOAD_ERR_NO_FILE);
        if ($uploadError !== UPLOAD_ERR_OK) {
            respond(400, ['ok' => false, 'message' => uploadErrorMessage($uploadError)]);
        }

        $fileSize = (int)($file['size'] ?? 0);
        if ($fileSize <= 0) {
            respond(400, ['ok' => false, 'message' => 'Uploaded image is empty.']);
        }
        if ($fileSize > MAX_IMAGE_UPLOAD_BYTES) {
            respond(413, ['ok' => false, 'message' => 'Uploaded image must be 50MB or smaller before optimization.']);
        }

        $temporaryPath = (string)($file['tmp_name'] ?? '');
        if ($temporaryPath === '' || !is_uploaded_file($temporaryPath)) {
            respond(400, ['ok' => false, 'message' => 'Uploaded image could not be verified.']);
        }

        $mimeType = (new finfo(FILEINFO_MIME_TYPE))->file($temporaryPath) ?: '';
        $allowedTypes = [
            'image/jpeg' => 'jpg',
            'image/png' => 'png',
            'image/webp' => 'webp',
        ];

        if (!isset($allowedTypes[$mimeType])) {
            respond(415, ['ok' => false, 'message' => 'Only JPG, PNG, and WEBP images are allowed.']);
        }

        $serviceSlug = uploadSafeSegment((string)($_POST['serviceSlug'] ?? 'service'));
        $slot = uploadSafeSegment((string)($_POST['slot'] ?? 'image'));
        $fileBaseName = $serviceSlug . '-' . $slot;
        $fileName = $fileBaseName . '.jpg';
        $siteRoot = dirname(__DIR__);
        $uploadDirectory = $siteRoot . DIRECTORY_SEPARATOR . 'images' . DIRECTORY_SEPARATOR . 'services';

        if (!is_dir($uploadDirectory) && !mkdir($uploadDirectory, 0755, true) && !is_dir($uploadDirectory)) {
            respond(500, ['ok' => false, 'message' => 'Upload directory could not be created.']);
        }

        $targetPath = $uploadDirectory . DIRECTORY_SEPARATOR . $fileName;
        try {
            $optimizedPath = createOptimizedUpload($temporaryPath, $mimeType, $targetPath);
        } catch (Throwable $error) {
            respond(500, ['ok' => false, 'message' => $error->getMessage()]);
        }

        deleteManagedServiceImage($siteRoot, (string)($_POST['previousImageUrl'] ?? ''));
        foreach (glob($uploadDirectory . DIRECTORY_SEPARATOR . $fileBaseName . '.*') ?: [] as $existingPath) {
            if (is_file($existingPath)) {
                @unlink($existingPath);
            }
        }

        try {
            $optimizedSize = moveOptimizedUpload($optimizedPath, $targetPath);
        } catch (Throwable $error) {
            respond(500, ['ok' => false, 'message' => $error->getMessage()]);
        }

        respond(200, [
            'ok' => true,
            'url' => 'images/services/' . $fileName . '?v=' . date('YmdHis') . bin2hex(random_bytes(2)),
            'optimizedBytes' => $optimizedSize,
        ]);
    }

    if ($action === 'counts' && $method === 'GET') {
        $user = requireUser($pdo);
        $pageViews = (int)$pdo->query(
            "SELECT COUNT(*) FROM visitor_events WHERE event_type = 'page_view'"
        )->fetchColumn();
        $totalVisits = (int)$pdo->query(
            "SELECT COUNT(DISTINCT visit_id) FROM visitor_events WHERE event_type = 'page_view'"
        )->fetchColumn();
        $deviceVisits = [
            'desktop' => 0,
            'mobile' => 0,
            'tablet' => 0,
            'unknown' => 0,
        ];
        $deviceRows = $pdo->query(
            "SELECT device_type, COUNT(DISTINCT visit_id) AS total
             FROM visitor_events
             WHERE event_type = 'page_view'
             GROUP BY device_type"
        )->fetchAll();
        foreach ($deviceRows as $deviceRow) {
            $deviceType = (string)($deviceRow['device_type'] ?? 'unknown');
            if (!array_key_exists($deviceType, $deviceVisits)) {
                $deviceType = 'unknown';
            }
            $deviceVisits[$deviceType] = (int)($deviceRow['total'] ?? 0);
        }
        $counts = [
            'employees' => (int)$pdo->query(
                "SELECT COUNT(*) FROM employees WHERE deleted_at IS NULL AND status = 'active'"
            )->fetchColumn(),
            'contentSections' => (int)$pdo->query('SELECT COUNT(*) FROM content_sections')->fetchColumn(),
            'services' => (int)$pdo->query('SELECT COUNT(*) FROM service_pages')->fetchColumn(),
            'serviceImages' => (int)$pdo->query('SELECT COUNT(*) FROM service_images')->fetchColumn(),
            'reels' => (int)$pdo->query('SELECT COUNT(*) FROM social_reels')->fetchColumn(),
            'galleryImages' => (int)$pdo->query('SELECT COUNT(*) FROM gallery_images')->fetchColumn(),
            'liveVisitors' => (int)$pdo->query(
                "SELECT COUNT(*) FROM visitor_sessions WHERE last_seen_at >= DATE_SUB(UTC_TIMESTAMP(), INTERVAL 2 MINUTE)"
            )->fetchColumn(),
            'totalVisits' => $totalVisits,
            'pageViews' => $pageViews,
            'desktopVisits' => $deviceVisits['desktop'],
            'mobileVisits' => $deviceVisits['mobile'],
            'tabletVisits' => $deviceVisits['tablet'],
            'unknownDeviceVisits' => $deviceVisits['unknown'],
        ];
        if (in_array(strtolower((string)($user['role'] ?? '')), ['admin', 'superadmin'], true)) {
            $counts['users'] = (int)$pdo->query('SELECT COUNT(*) FROM users')->fetchColumn();
        }
        respond(200, ['ok' => true, 'counts' => $counts]);
    }

    respond(404, ['ok' => false, 'message' => 'Endpoint not found.']);
} catch (Throwable $error) {
    respond(500, ['ok' => false, 'message' => $error->getMessage()]);
}