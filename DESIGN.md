---
name: ANNT
description: A simple companion for two stream timers.
colors:
  background: "#f4f3f8"
  surface: "#ffffff"
  text: "#24232b"
  muted: "#686575"
  accent: "#6650af"
  border: "#e4e1eb"
typography:
  body:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
  timer:
    fontFamily: "system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif"
    fontSize: "48px"
    fontWeight: 650
    lineHeight: 1.1
rounded:
  surface: "16px"
  control: "8px"
spacing:
  gap: "20px"
  surface: "30px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.surface}"
    rounded: "{rounded.control}"
    padding: "10px 15px"
---

# Design System: ANNT

## Overview

A quiet, light interface gives the two timers priority. Connection is readily available; settings and activity are secondary. State labels distinguish confirmed, unknown, and estimated cooldowns.

## Colors

A pale lavender-gray background supports white surfaces and dark text. Purple identifies interactive controls; subdued category colors distinguish fishing from packs.

## Typography

The system sans-serif stack is used throughout. Tabular numerals make changing timer values stable. Headings and timer values provide hierarchy without decorative typography.

## Layout

The content is centered within a 1060px maximum width. Timer panels form two columns above 700px and one column below it. The connection form and settings reflow on narrow screens.

## Elevation & Depth

Surfaces are flat. Fine borders distinguish white panels from the background; no shadow is used for elevation.

## Shapes

Panels use 16px corners, controls use 8px corners, and small icon backgrounds use 12px corners.

## Components

Buttons use a filled purple primary action and outlined secondary actions. Inputs have visible borders. Settings use a labeled toggle button; activity uses native disclosure. Interactive elements have a visible focus outline. Timer panels show the countdown, state, most recent result, and collection link.

## Do's and Don'ts

- Do keep the two timers immediately visible.
- Do label uncertain estimates and unknown states explicitly.
- Do keep secondary actions accessible without dominating the timers.
- Don't present an uncertain elapsed estimate as ready.
