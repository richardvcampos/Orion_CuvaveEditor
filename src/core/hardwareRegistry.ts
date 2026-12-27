import type { DeviceInfo20 } from '../types/cubebaby';
import { getBlockSizeForChipId } from './protocol';

export type HardwareVerificationStatus = 'verified' | 'unverified' | 'unknown';
export type HardwareWriteOperation = 'mem5_live' | 'mem5_save' | 'usb_loopback';

export interface HardwareVariantProfile {
  chipId: number;
  name: string;
  status: HardwareVerificationStatus;
  blockSize: number;
  allowMem5LiveWrite: boolean;
  allowMem5SaveBank: boolean;
  allowUsbLoopbackWrite: boolean;
  notes: string;
}

export const HARDWARE_VARIANTS: readonly HardwareVariantProfile[] = [
  {
    chipId: 0x4f06,
    name: 'Cube Baby Guitar (WS102)',
    status: 'verified',
    blockSize: 128,
    allowMem5LiveWrite: true,
    allowMem5SaveBank: true,
    allowUsbLoopbackWrite: true,
    notes: 'Verificado em hardware real: leitura/escrita mem 5 (A/B/C), sync ao vivo (AMP/IR/MOD/DLY/REV) e USB Loopback 0x3000.',
  },
  {
    chipId: 0x76df,
    name: 'Cube Baby Bass',
    status: 'unverified',
    blockSize: 128,
    allowMem5LiveWrite: false,
    allowMem5SaveBank: false,
    allowUsbLoopbackWrite: false,
    notes: 'Aguardando relatório [HARDWARE] da comunidade. Leitura e backup 0x23 liberados; escrita travada por segurança.',
  },
  {
    chipId: 0x4fce,
    name: 'Cube Baby Acoustic (AC)',
    status: 'unverified',
    blockSize: 128,
    allowMem5LiveWrite: false,
    allowMem5SaveBank: false,
    allowUsbLoopbackWrite: false,
    notes: 'Aguardando relatório [HARDWARE] da comunidade. Leitura e backup 0x23 liberados; escrita travada por segurança.',
  },
  {
    chipId: 0x5032,
    name: 'Cube Baby Black / V2',
    status: 'unverified',
    blockSize: 128,
    allowMem5LiveWrite: false,
    allowMem5SaveBank: false,
    allowUsbLoopbackWrite: false,
    notes: 'Aguardando relatório [HARDWARE] da comunidade. Leitura e backup 0x23 liberados; escrita travada por segurança.',
  },
] as const;

const PROFILE_BY_CHIP_ID = new Map<number, HardwareVariantProfile>(
  HARDWARE_VARIANTS.map((p) => [p.chipId, p])
);

export function formatChipIdHex(chipId: number): string {
  return `0x${(chipId >>> 0).toString(16).toUpperCase().padStart(4, '0')}`;
}

export function getHardwareProfile(chipId: number): HardwareVariantProfile {
  const known = PROFILE_BY_CHIP_ID.get(chipId >>> 0);
  if (known) return known;
  return {
    chipId: chipId >>> 0,
    name: `Modelo não registrado (${formatChipIdHex(chipId)})`,
    status: 'unknown',
    blockSize: getBlockSizeForChipId(chipId >>> 0),
    allowMem5LiveWrite: false,
    allowMem5SaveBank: false,
    allowUsbLoopbackWrite: false,
    notes: 'Chip ID ainda não validado no registro. Escrita bloqueada por segurança; faça apenas backup somente-leitura e envie um relatório [HARDWARE].',
  };
}

export function checkWriteAllowedForDevice(
  deviceInfo: DeviceInfo20 | null,
  operation: HardwareWriteOperation
): { allowed: boolean; reason: string; profile: HardwareVariantProfile | null } {
  if (!deviceInfo) {
    // Enquanto 0x2100 não foi respondido logo após conectar, não bloqueia fluxo já validado em hardware;
    // assim que 0x2100 responde com um chip não verificado, o app ativa readOnlyLock imediatamente.
    return { allowed: true, reason: '', profile: null };
  }

  const profile = getHardwareProfile(deviceInfo.chipId);
  const allowed =
    operation === 'mem5_live'
      ? profile.allowMem5LiveWrite
      : operation === 'mem5_save'
      ? profile.allowMem5SaveBank
      : profile.allowUsbLoopbackWrite;

  if (allowed) {
    return { allowed: true, reason: '', profile };
  }

  return {
    allowed: false,
    profile,
    reason: `Escrita bloqueada por segurança para ${profile.name} (${formatChipIdHex(
      profile.chipId
    )}): variante ainda não verificada. Apenas leitura e backup 0x23 estão liberados.`,
  };
}
