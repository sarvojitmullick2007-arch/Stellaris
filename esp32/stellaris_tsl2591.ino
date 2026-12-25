/*
 * STELLARIS — ESP32 + TSL2591 Ambient Light Telemetry Firmware
 *
 * Hardware Wiring (I2C):
 *   TSL2591 VIN -> ESP32 3.3V
 *   TSL2591 GND -> ESP32 GND
 *   TSL2591 SDA -> ESP32 GPIO 21
 *   TSL2591 SCL -> ESP32 GPIO 22
 *
 * Libraries required (Arduino Library Manager):
 *   - Adafruit TSL2591 Library
 *   - Adafruit Unified Sensor
 *   - ArduinoJson (v6/v7)
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <Wire.h>
#include <Adafruit_Sensor.h>
#include <Adafruit_TSL2591.h>

const char* WIFI_SSID = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD = "YOUR_WIFI_PASSWORD";
const char* STELLARIS_ENDPOINT = "http://192.168.1.100:8000/api/sensors/readings";

const char* DEVICE_ID = "ESP32-OBS-01";
const char* SITE_LOCATION = "Bengaluru, India";
const unsigned long SAMPLE_INTERVAL_MS = 15000;

Adafruit_TSL2591 tsl = Adafruit_TSL2591(2591);
bool sensorReady = false;

void configureSensor() {
  if (!tsl.begin()) {
    Serial.println("[STELLARIS] ERROR: TSL2591 not detected on I2C bus.");
    sensorReady = false;
    return;
  }
  sensorReady = true;
  // High gain & 400ms integration for low-light night-sky ambient monitoring
  tsl.setGain(TSL2591_GAIN_HIGH);
  tsl.setTiming(TSL2591_INTEGRATIONTIME_400MS);
  Serial.println("[STELLARIS] TSL2591 initialized (HIGH gain, 400ms).");
}

void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);

  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("[STELLARIS] Connecting to Wi-Fi");
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\n[STELLARIS] Wi-Fi connected. IP: " + WiFi.localIP().toString());
  configureSensor();
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.reconnect();
    delay(3000);
    return;
  }

  float lux = 0.0f;
  uint16_t ir = 0;
  uint16_t full = 0;
  uint16_t visible = 0;
  String sensorStatus = "ok";

  if (!sensorReady) {
    configureSensor();
  }

  if (sensorReady) {
    uint32_t lum = tsl.getFullLuminosity();
    ir = lum >> 16;
    full = lum & 0xFFFF;
    visible = (full >= ir) ? (full - ir) : 0;
    lux = tsl.calculateLux(full, ir);

    if (isnan(lux) || lux < 0.0f) {
      lux = 0.0f;
      sensorStatus = "saturated";
    }
  } else {
    sensorStatus = "error";
  }

  String payload = "{";
  payload += "\"device_id\":\"" + String(DEVICE_ID) + "\",";
  payload += "\"lux\":" + String(lux, 4) + ",";
  payload += "\"ir_raw\":" + String(ir) + ",";
  payload += "\"full_spectrum_raw\":" + String(full) + ",";
  payload += "\"visible_raw\":" + String(visible) + ",";
  payload += "\"gain\":\"HIGH\",";
  payload += "\"integration_time_ms\":400,";
  payload += "\"sensor_status\":\"" + sensorStatus + "\",";
  payload += "\"location\":\"" + String(SITE_LOCATION) + "\",";
  payload += "\"is_simulated\":false";
  payload += "}";

  HTTPClient http;
  http.begin(STELLARIS_ENDPOINT);
  http.addHeader("Content-Type", "application/json");
  int code = http.POST(payload);
  Serial.printf("[STELLARIS] POST %s -> HTTP %d | lux=%.4f\n", STELLARIS_ENDPOINT, code, lux);
  http.end();

  delay(SAMPLE_INTERVAL_MS);
}
