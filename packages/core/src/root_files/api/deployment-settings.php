<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, no-cache, must-revalidate, max-age=0');

function respond(int $status, array $body): void {
    http_response_code($status);
    echo json_encode($body, JSON_UNESCAPED_SLASHES);
    exit;
}

function read_settings(): array {
    $defaults_path = __DIR__ . '/deployment-defaults.json';
    $defaults = is_file($defaults_path) ? json_decode((string) file_get_contents($defaults_path), true) : null;
    if (!is_array($defaults)) $defaults = [];

    $saved_path = __DIR__ . '/data/settings.json';
    $saved = is_file($saved_path) ? json_decode((string) file_get_contents($saved_path), true) : null;
    return array_merge($defaults, is_array($saved) ? $saved : []);
}

function bearer_token(): string {
    $header = $_SERVER['HTTP_AUTHORIZATION'] ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION'] ?? '';
    if (preg_match('/^Bearer\s+(.+)$/i', trim($header), $matches)) return trim($matches[1]);
    return '';
}

function is_owner(string $token, string $owner_login_id): bool {
    if ($token === '' || $owner_login_id === '' || !function_exists('curl_init')) return false;
    $curl = curl_init('https://api.derivws.com/trading/v1/options/accounts');
    curl_setopt_array($curl, [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => 10,
        CURLOPT_HTTPHEADER => ['Authorization: Bearer ' . $token, 'Accept: application/json'],
    ]);
    $response = curl_exec($curl);
    $status = (int) curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);
    if (!is_string($response) || $status !== 200) return false;
    $payload = json_decode($response, true);
    $accounts = $payload['data'] ?? [];
    if (!is_array($accounts)) return false;
    foreach ($accounts as $account) {
        if (($account['account_id'] ?? '') === $owner_login_id) return true;
    }
    return false;
}

$settings = read_settings();
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    respond(200, $settings);
}
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: GET, POST');
    respond(405, ['error' => 'Method not allowed']);
}

$owner_login_id = (string) ($settings['admin_login_id'] ?? '');
if (!is_owner(bearer_token(), $owner_login_id)) respond(403, ['error' => 'Only the configured owner Deriv account can update deployment settings.']);

if (isset($_FILES['logo'])) {
    $file = $_FILES['logo'];
    if (!is_array($file) || ($file['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) respond(400, ['error' => 'Choose a logo image and try again.']);
    if (($file['size'] ?? 0) > 2 * 1024 * 1024) respond(400, ['error' => 'Logo images must be 2 MB or smaller.']);
    if (!is_uploaded_file((string) ($file['tmp_name'] ?? ''))) respond(400, ['error' => 'The uploaded file could not be verified.']);

    $mime = (new finfo(FILEINFO_MIME_TYPE))->file((string) $file['tmp_name']);
    $extensions = ['image/png' => 'png', 'image/jpeg' => 'jpg', 'image/webp' => 'webp'];
    if (!isset($extensions[$mime])) respond(400, ['error' => 'Use a PNG, JPG, or WebP logo image.']);

    $upload_directory = dirname(__DIR__) . '/brand/uploads';
    if (!is_dir($upload_directory) && !mkdir($upload_directory, 0755, true) && !is_dir($upload_directory)) {
        respond(500, ['error' => 'Unable to create the logo upload folder.']);
    }
    $filename = 'logo-' . bin2hex(random_bytes(12)) . '.' . $extensions[$mime];
    if (!move_uploaded_file((string) $file['tmp_name'], $upload_directory . '/' . $filename)) {
        respond(500, ['error' => 'Unable to save the uploaded logo. Check folder permissions.']);
    }
    respond(200, ['success' => true, 'path' => 'brand/uploads/' . $filename]);
}

$input = json_decode((string) file_get_contents('php://input'), true);
if (!is_array($input)) respond(400, ['error' => 'Invalid JSON body']);
$app_id = trim((string) ($input['app_id'] ?? ''));
$hostname = strtolower(trim((string) ($input['production_hostname'] ?? '')));
$redirect_uri = trim((string) ($input['oauth_redirect_uri'] ?? ''));
$admin_login_id = strtoupper(trim((string) ($input['admin_login_id'] ?? '')));
$brand_name = trim((string) ($input['brand_name'] ?? ''));
$platform_name = trim((string) ($input['platform_name'] ?? ''));
$brand_logo = trim((string) ($input['brand_logo'] ?? ''));
$brand_logo_dark = trim((string) ($input['brand_logo_dark'] ?? ''));
$platform_logo = trim((string) ($input['platform_logo'] ?? ''));
$platform_description = trim((string) ($input['platform_description'] ?? ''));
$brand_primary_color = strtoupper(trim((string) ($input['brand_primary_color'] ?? '')));
$brand_accent_color = strtoupper(trim((string) ($input['brand_accent_color'] ?? '')));
$seo_title = trim((string) ($input['seo_title'] ?? ''));
$seo_description = trim((string) ($input['seo_description'] ?? ''));
$launch_tagline = trim((string) ($input['launch_tagline'] ?? ''));
$launch_welcome = trim((string) ($input['launch_welcome'] ?? ''));
$launch_subtitle = trim((string) ($input['launch_subtitle'] ?? ''));
$launch_footer = trim((string) ($input['launch_footer'] ?? ''));
if (!preg_match('/^[A-Za-z0-9_-]{5,80}$/', $app_id)) respond(400, ['error' => 'Enter a valid Deriv OAuth app ID.']);
if (!preg_match('/^[A-Z]{2,4}[0-9]{5,12}$/', $admin_login_id)) respond(400, ['error' => 'Enter a valid Deriv login ID.']);
foreach (['brand name' => $brand_name, 'platform name' => $platform_name] as $label => $value) {
    if ($value === '' || strlen($value) > 100) respond(400, ['error' => 'Enter a ' . $label . ' with no more than 100 characters.']);
}
if (strlen($platform_description) > 500) respond(400, ['error' => 'Platform description must be 500 characters or fewer.']);
if (strlen($seo_title) > 160 || strlen($seo_description) > 500) respond(400, ['error' => 'Search title or description is too long.']);
if (strlen($launch_tagline) > 100 || strlen($launch_welcome) > 150 || strlen($launch_subtitle) > 300 || strlen($launch_footer) > 150) {
    respond(400, ['error' => 'Loading screen text exceeds its allowed length.']);
}
foreach (['brand logo' => $brand_logo, 'dark logo' => $brand_logo_dark, 'platform logo' => $platform_logo] as $label => $value) {
    if ($value === '' || strlen($value) > 500 || preg_match('/[<>"\']/', $value) || (!preg_match('/^https:\/\//i', $value) && preg_match('/(^|\/)\.\.($|\/)/', $value))) {
        respond(400, ['error' => 'Enter a safe relative path or HTTPS URL for the ' . $label . '.']);
    }
    if (preg_match('/^https:\/\//i', $value) && !filter_var($value, FILTER_VALIDATE_URL)) respond(400, ['error' => 'The ' . $label . ' URL is invalid.']);
}
if (!preg_match('/^#[0-9A-F]{6}$/', $brand_primary_color) || !preg_match('/^#[0-9A-F]{6}$/', $brand_accent_color)) respond(400, ['error' => 'Brand colors must be six-digit hex colors such as #00E5C0.']);
if (strlen($hostname) > 253 || !preg_match('/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/', $hostname)) respond(400, ['error' => 'Enter a valid domain name without a protocol or path.']);
if (!filter_var($redirect_uri, FILTER_VALIDATE_URL) || substr($redirect_uri, 0, 8) !== 'https://' || strtolower((string) parse_url($redirect_uri, PHP_URL_HOST)) !== $hostname || !in_array(parse_url($redirect_uri, PHP_URL_PATH), ['/', '/callback', '/bot/official/callback'], true)) {
    respond(400, ['error' => 'The OAuth redirect URI must use this domain and end in /, /callback, or /bot/official/callback.']);
}

$directory = __DIR__ . '/data';
if (!is_dir($directory) && !mkdir($directory, 0750, true) && !is_dir($directory)) respond(500, ['error' => 'Unable to create the private settings folder.']);
$saved_path = $directory . '/settings.json';
$saved = [
    'app_id' => $app_id,
    'production_hostname' => $hostname,
    'oauth_redirect_uri' => $redirect_uri,
    'admin_login_id' => $admin_login_id,
    'brand_name' => $brand_name,
    'platform_name' => $platform_name,
    'brand_logo' => $brand_logo,
    'brand_logo_dark' => $brand_logo_dark,
    'platform_logo' => $platform_logo,
    'platform_description' => $platform_description,
    'brand_primary_color' => $brand_primary_color,
    'brand_accent_color' => $brand_accent_color,
    'seo_title' => $seo_title,
    'seo_description' => $seo_description,
    'launch_tagline' => $launch_tagline,
    'launch_welcome' => $launch_welcome,
    'launch_subtitle' => $launch_subtitle,
    'launch_footer' => $launch_footer,
];
if (file_put_contents($saved_path, json_encode($saved, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), LOCK_EX) === false) respond(500, ['error' => 'Unable to save settings on the server. Check folder permissions.']);
@chmod($saved_path, 0640);
respond(200, ['success' => true, 'settings' => $saved]);
