/*
 * STELLARIS ESP32 connectivity heartbeat firmware.
 * The digital input confirms that the ESP32 is communicating with the backend.
 * Its HIGH/LOW state is never sent as a light measurement.
 */

#include <WiFi.h>
#include <HTTPClient.h>

const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* STELLARIS_ENDPOINT = "http://192.168.1.100:8000/api/sensors/heartbeat";

const char* DEVICE_ID = "ESP32-OBS-01";
const char* SITE_LOCATION = "Observation site";
const uint8_t DIGITAL_SIGNAL_PIN = 27;
const unsigned long HEARTBEAT_INTERVAL_MS = 10000;

void setup() {
  Serial.begin(115200);
  pinMode(DIGITAL_SIGNAL_PIN, INPUT);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("[STELLARIS] Connecting to Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n[STELLARIS] Wi-Fi connected. IP: " + WiFi.localIP().toString());
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.reconnect();
    delay(1000);
    return;
  }

  const bool signalHigh = digitalRead(DIGITAL_SIGNAL_PIN) == HIGH;
  String payload = "{";
  payload += "\"device_id\":\"" + String(DEVICE_ID) + "\",";
  payload += "\"signal_high\":" + String(signalHigh ? "true" : "false") + ",";
  payload += "\"location\":\"" + String(SITE_LOCATION) + "\"";
  payload += "}";

  HTTPClient http;
  http.begin(STELLARIS_ENDPOINT);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(payload);
  Serial.printf("[STELLARIS] Heartbeat -> HTTP %d | digital signal=%s\n", code, signalHigh ? "HIGH" : "LOW");
  http.end();

  delay(HEARTBEAT_INTERVAL_MS);
}
