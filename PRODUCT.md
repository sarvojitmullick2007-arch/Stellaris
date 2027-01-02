# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Astronomy enthusiasts, student observers, and small observatories use STELLARIS to review observing conditions, ambient light readings, air-quality information, sky-image analysis, and astronomical calculations in one place.

## Product Purpose

STELLARIS brings environmental telemetry and astronomical information together to help observers understand conditions and plan observing sessions.

## Positioning

STELLARIS is a technically credible astronomy observation and environmental telemetry platform. It combines local ambient light sensing, air-quality context, sky-image analysis, and astronomical calculations in a professional, dependable workspace.

## Operating Context

Observers can review local sensor telemetry and environmental data alongside celestial calculations, analyze sky images, plan observations, and consult historical data and reports. The system includes an ESP32 and TSL2591 sensor, a web frontend, and a backend for data and calculations.

## Capabilities and Constraints

- Preserve the existing frontend's overall design, page structure, navigation, features, routes, interactions, and astronomy-inspired identity. Do not replace pages or make broad structural changes as part of focused refinements.
- Inspect relevant existing code first and make the smallest coherent changes needed for each requested improvement. Reuse the current stack and components; add dependencies only when essential.
- Preserve frontend behavior and integrations. Do not change backend APIs, authentication, scientific calculations, ML models, sensor logic, or data semantics during frontend refinement.
- Clearly distinguish live, cached, manual, simulated, unavailable, and indicative data. Never present these as verified live measurements when they are not.
- Report TSL2591 readings as local ambient illuminance in lux, not calibrated astronomical sky brightness or limiting stellar magnitude. Air-quality indicators are not direct measurements of cloud cover or astronomical seeing. Smartphone sky-image analysis is uncalibrated and subject to camera and environmental limitations.

## Brand Commitments

The product is named STELLARIS. Preserve its refined deep-space and astronomy-inspired identity. Future refinements should feel professional, dependable, and premium while keeping effects restrained and purposeful. Avoid generic luxury styling, excessive gold, decorative clutter, and distractions from technical information.

## Evidence on Hand

The repository contains the existing application, sensor firmware, models, documentation, and frontend assets. See `README.md`, `frontend/`, `backend/`, `esp32/`, and `ml/` for the current implementation and measurement limitations.

## Product Principles

- Communicate real measurements and calculated results clearly, including their source and limitations.
- Bring observing conditions and astronomical context together in one usable workspace.
- Preserve established workflows and integrations while making focused, coherent improvements.
- Support clear hierarchy, consistency, responsive use, accessible contrast, and visible focus states without distracting from technical information.
