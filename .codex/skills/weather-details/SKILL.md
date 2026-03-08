---
name: weather-details
description: Look up current weather and forecast details for a user-provided location, then summarize the conditions, temperatures, precipitation, wind, and notable advisories. Use when the user asks for weather, forecast, rain or snow chances, travel weather, or climate conditions for a city, region, address, landmark, or destination.
---

# Weather Details

## Overview

Use the built-in weather tool to fetch current conditions and the relevant forecast window for the location the user names. Keep the flow simple: resolve the place, fetch the weather, then answer with concrete conditions and exact dates.

## Quick Start

- Extract the requested location exactly as the user provided it.
- If the location is missing or ambiguous, ask one short clarifying question before calling tools.
- Use the weather tool first; do not guess current conditions.
- Match the duration to the request:
  - current weather or "today" -> current day or default forecast window
  - weekend or next few days -> set a short duration that covers the request
  - weekly outlook -> use up to 7 days if available
- Report the result with exact dates, local conditions, temperature range, precipitation chance, wind, and any severe-weather note if present.

## Workflow

### 1. Resolve the location

- Prefer the user's most specific place string.
- If the place name can refer to multiple regions, ask for the missing country, state, or province.
- If the user says "here" or "my city" and no location context is available, ask for the city and region.
- Preserve the user's intended time frame, such as "today", "tomorrow", "this weekend", or "next 3 days".

### 2. Fetch the weather

- Use the weather tool as the primary source.
- Request the shortest duration that fully answers the user.
- If the user asks for a comparison across multiple places, fetch each location separately and compare only the metrics the user cares about.
- If the tool cannot resolve the place, ask for a more precise location instead of inventing one.

### 3. Summarize the result

- Lead with the direct answer: current weather or forecast headline.
- Include the most decision-useful details:
  - weather condition
  - current temperature and feels-like temperature when available
  - daily high and low for forecasted days
  - precipitation chance or expected rain/snow
  - wind
  - humidity or visibility when relevant
  - severe-weather alerts or notable hazards when present
- Use exact dates when the user refers to relative dates.
- Keep the answer concise unless the user explicitly asks for more detail.

## Response Pattern

Use a compact structure like this when it fits the request:

```text
[Location] weather summary

Current:
- Condition
- Temperature / feels like
- Wind / humidity
- Alerts if any

Forecast:
- [Exact date]: high / low, condition, precipitation note
- [Exact date]: high / low, condition, precipitation note

Practical note:
- One short sentence only when useful, such as umbrella, heat, wind, snow, or travel impact
```

## Guardrails

- Do not fabricate live weather data.
- Do not over-explain meteorology when the user only wants the forecast.
- Call out uncertainty if the location match is not exact.
- Mention the unit system when it may not be obvious.
- Prefer useful detail over long prose.
