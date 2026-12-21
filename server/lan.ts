import os from "node:os";

/**
 * Приоритеты адресов для QR-ссылки:
 *  0 — 192.168.* и 10.*      (типичная домашняя/рабочая сеть)
 *  1 — 172.16-31.*           (на Windows чаще всего виртуальные адаптеры WSL/Hyper-V/Docker)
 *  2 — прочие внешние адреса
 *  3 — 169.254.* (link-local) — только если больше ничего нет
 */
function addressPriority(ip: string): number {
  if (ip.startsWith("192.168.") || ip.startsWith("10.")) {
    return 0;
  }
  if (ip.startsWith("172.")) {
    const second = Number(ip.split(".")[1]);
    if (second >= 16 && second <= 31) {
      return 1;
    }
  }
  if (ip.startsWith("169.254.")) {
    return 3;
  }
  return 2;
}

/** IPv4-адрес для ссылки/QR-кода пультов */
export function getLanIp(): string | null {
  const candidates: { address: string; priority: number }[] = [];
  const interfaces = os.networkInterfaces();
  for (const addresses of Object.values(interfaces)) {
    for (const address of addresses ?? []) {
      if (address.family !== "IPv4" || address.internal) {
        continue;
      }
      candidates.push({
        address: address.address,
        priority: addressPriority(address.address),
      });
    }
  }
  candidates.sort((a, b) => a.priority - b.priority);
  return candidates[0]?.address ?? null;
}
