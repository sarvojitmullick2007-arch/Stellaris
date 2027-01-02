/*
 * Optional STELLARIS TinyML demonstration. This is NOT the deployed heartbeat
 * sketch. Input: ten host-encoded INT8 weather features, not LDR measurements.
 * Requires an ESP32-compatible TensorFlow Lite Micro library.
 */
#include <Arduino.h>
#include <errno.h>
#include <math.h>
#include <stdlib.h>
#include <tensorflow/lite/micro/micro_interpreter.h>
#include <tensorflow/lite/micro/micro_mutable_op_resolver.h>
#include <tensorflow/lite/schema/schema_generated.h>
#include "forecast_model_data.h"

constexpr uint8_t kLdrPin = 27;  // Same digital input as the current heartbeat.
constexpr size_t kArenaBytes = 16 * 1024;  // Starting allocation, verify on device.
alignas(16) static uint8_t tensor_arena[kArenaBytes];
static tflite::MicroInterpreter* interpreter = nullptr;

// Contract from the archived candidate metadata; keep it synchronized.
constexpr float kInputScale = 0.023687221109867096f;
constexpr int kInputZero = 8;
constexpr float kOutputScale = 0.016332922503352165f;
constexpr int kOutputZero = 20;
constexpr float kYMean[3] = {44.95710489056715f, 3.2081958469778633f, 74.87056945346022f};
constexpr float kYStd[3] = {28.183059025807562f, 0.5965546740744321f, 10.498313898613848f};
// Host-generated from python -m ml.extended_forecast --demo.
constexpr int8_t kDemoInput[10] = {-17, 22, -16, -12, 12, -9, 1, 69, 9, 70};
constexpr int8_t kDemoExpected[3] = {-17, 7, -14};

static bool isTensor(const TfLiteTensor* t, int width, float scale, int zero) {
  return t && t->type == kTfLiteInt8 && t->dims && t->dims->size == 2 &&
         t->dims->data[0] == 1 && t->dims->data[1] == width &&
         fabsf(t->params.scale - scale) < 1e-8f && t->params.zero_point == zero;
}

static void runForecast(const int8_t input[10], bool synthetic) {
  if (!interpreter) return;
  for (int i = 0; i < 10; ++i) interpreter->input(0)->data.int8[i] = input[i];
  const uint32_t start = micros();
  if (interpreter->Invoke() != kTfLiteOk) {
    Serial.println("ML invocation failed");
    return;
  }
  const uint32_t elapsed = micros() - start;
  const auto* output = interpreter->output(0)->data.int8;
  float weather[3];
  bool parity = true;
  for (int i = 0; i < 3; ++i) {
    weather[i] = (static_cast<int>(output[i]) - kOutputZero) * kOutputScale
                 * kYStd[i] + kYMean[i];
    weather[i] = i == 1 ? max(0.0f, weather[i]) : constrain(weather[i], 0.0f, 100.0f);
    // Different integer kernels can differ by a quantization step; report it.
    if (abs(static_cast<int>(output[i]) - kDemoExpected[i]) > 1) parity = false;
  }
  Serial.printf("source=%s raw_int8=[%d,%d,%d] inference_us=%lu\n",
                synthetic ? "synthetic_demo" : "external_encoded_weather",
                output[0], output[1], output[2], static_cast<unsigned long>(elapsed));
  Serial.printf("cloudcover_pct=%.3f visibility_km=%.3f humidity_pct=%.3f\n",
                weather[0], weather[1], weather[2]);
  if (synthetic) Serial.printf("demo_parity_within_one_int8_step=%s\n", parity ? "PASS" : "FAIL");
  Serial.printf("ldr_digital_state=%s (threshold state only; independent of forecast)\n",
                digitalRead(kLdrPin) == HIGH ? "HIGH" : "LOW");
}

// Exactly ten comma-separated integers, no partial frames or silent clipping.
static bool parseInput(char* line, int8_t input[10]) {
  char* p = line;
  for (int i = 0; i < 10; ++i) {
    char* end = nullptr;
    errno = 0;
    long v = strtol(p, &end, 10);
    if (p == end || errno || v < -128 || v > 127) return false;
    input[i] = static_cast<int8_t>(v);
    if (i < 9) {
      if (*end != ',') return false;
      p = end + 1;
    } else if (*end != '\0') return false;
  }
  return true;
}

void setup() {
  Serial.begin(115200);
  pinMode(kLdrPin, INPUT);
  const auto* model = tflite::GetModel(stellaris_forecast_model);
  if (model->version() != TFLITE_SCHEMA_VERSION) {
    Serial.println("TFLite schema mismatch");
    return;
  }
  static tflite::MicroMutableOpResolver<1> resolver;
  if (resolver.AddFullyConnected() != kTfLiteOk) {
    Serial.println("Failed to register FullyConnected");
    return;
  }
  static tflite::MicroInterpreter runner(model, resolver, tensor_arena, sizeof(tensor_arena));
  if (runner.AllocateTensors() != kTfLiteOk ||
      !isTensor(runner.input(0), 10, kInputScale, kInputZero) ||
      !isTensor(runner.output(0), 3, kOutputScale, kOutputZero)) {
    Serial.println("Allocation or model contract failed");
    return;
  }
  interpreter = &runner;
  Serial.printf("STELLARIS experimental INT8: model_bytes=%u arena_capacity=%u\n",
                stellaris_forecast_model_len, static_cast<unsigned>(kArenaBytes));
  runForecast(kDemoInput, true);
  Serial.println("Send ten comma-separated INT8 features from the host CLI; newline to run.");
}

void loop() {
  static char line[96];
  static size_t used = 0;
  static bool overflow = false;
  while (Serial.available()) {
    const char c = static_cast<char>(Serial.read());
    if (c == '\r') continue;
    if (c == '\n') {
      line[used] = '\0';
      int8_t input[10];
      if (!overflow && parseInput(line, input)) runForecast(input, false);
      else Serial.println("Invalid frame: expected ten INT8 integers");
      used = 0;
      overflow = false;
    } else if (!overflow) {
      if (used < sizeof(line) - 1) line[used++] = c;
      else overflow = true;
    }
  }
  delay(5);
}
