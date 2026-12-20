<?php
// Standalone WordPress API stubs. No network requests.
define('ABSPATH', __DIR__);
function add_action(...$args) {}
function add_filter(...$args) {}
function do_action(...$args) {}
class WP_Error { public function __construct(...$args) {} }
function plugin_basename($name) { return basename($name); }
function wp_basename($name) { return basename($name); }
function wp_check_filetype($path) { return ['type' => 'text/plain']; }
function get_option($key) { return $key === 'sendport_from_email' ? 'sender@example.org' : 'fixture'; }
function wp_json_encode($data) { return json_encode($data); }
function is_wp_error($response) { return false; }
function wp_remote_retrieve_response_code($response) { return 200; }
function wp_remote_retrieve_body($response) { return json_encode(['status' => $GLOBALS['outcome']]); }
function wp_remote_post($url, $request) {
    $data = json_decode($request['body'], true);
    if (base64_decode($data['attachments'][0]['content']) !== file_get_contents(__FILE__)) throw new Exception('Attachment mismatch');
    if ($data['to'] !== ['to@example.org', 'bcc@example.org']) throw new Exception('Envelope mismatch');
    return [];
}
require __DIR__ . '/../public/downloads/sendport-smtp.php';
$plugin = new Sendport_SMTP_Plugin();
foreach (['failed' => false, 'queued' => true, 'delivered' => true] as $outcome => $expected) {
    $ok = $plugin->intercept_wp_mail(null, ['to' => 'to@example.org', 'subject' => 'Test',
        'message' => '<p>Hello</p>', 'headers' => ['Bcc: bcc@example.org'], 'attachments' => [__FILE__]]);
    if ($ok !== $expected) throw new Exception('Incorrect plugin result for ' . $outcome);
}
echo "WordPress attachment, recipient and status checks passed.\n";
