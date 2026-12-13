// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Iosif Nicolae. See LICENSE-MIT.
export type OscArg = string | number | Buffer;

export interface OscMessage {
  address: string;
  args: OscArg[];
}
