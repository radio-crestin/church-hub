// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
import type { ParameterMetadata, SetOptions } from './device-driver.js';

/** Throws when a write to this parameter is not allowed: read-only status, or a command the user has not confirmed. */
export function assertWritable(meta: ParameterMetadata, options: SetOptions = {}): void {
  if (meta.readonly) throw new Error(`${meta.address} is read-only: the mixer reports it.`);
  if (meta.confirm && !options.confirmed) {
    throw new Error(`${meta.address} needs the user's explicit confirmation: ${meta.confirm} Ask the user, then set it again with confirm: true.`);
  }
}
