/* ESP-01 fence lock and outside LED controller. Set Wi-Fi credentials first. */
#include <ESP8266WiFi.h>
#include <ESP8266WebServer.h>
#include <Servo.h>

const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
// ESP-01 has only GPIO0 and GPIO2. Do not pull either LOW during boot.
// Power the servo externally and connect its ground to ESP-01 ground.
constexpr uint8_t SERVO_PIN = 0, LED_PIN = 2;
constexpr int LOCKED_ANGLE = 0, UNLOCKED_ANGLE = 90;
ESP8266WebServer server(80);
Servo fenceServo;
bool fenceLocked = true, ledOn = false;

void sendStatus() {
  String body = "{\"fence_locked\":";
  body += fenceLocked ? "true" : "false";
  body += ",\"led_on\":";
  body += ledOn ? "true" : "false";
  server.send(200, "application/json", body + "}");
}
void toggleFence() { fenceLocked = !fenceLocked; fenceServo.write(fenceLocked ? LOCKED_ANGLE : UNLOCKED_ANGLE); sendStatus(); }
void toggleLed() { ledOn = !ledOn; digitalWrite(LED_PIN, ledOn ? HIGH : LOW); sendStatus(); }
void setup() {
  Serial.begin(115200);
  pinMode(LED_PIN, OUTPUT); digitalWrite(LED_PIN, LOW);
  fenceServo.attach(SERVO_PIN); fenceServo.write(LOCKED_ANGLE);
  WiFi.mode(WIFI_STA); WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  while (WiFi.status() != WL_CONNECTED) { delay(500); Serial.print('.'); }
  Serial.print("\nESP-01 IP: http://"); Serial.println(WiFi.localIP());
  server.on("/fence", HTTP_GET, toggleFence);
  server.on("/led", HTTP_GET, toggleLed);
  server.on("/status", HTTP_GET, sendStatus);
  server.onNotFound([]() { server.send(404, "application/json", "{\"error\":\"Not found\"}"); });
  server.begin();
}
void loop() { server.handleClient(); }
