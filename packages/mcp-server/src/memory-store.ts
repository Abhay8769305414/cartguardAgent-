export interface ScopedMemoryRecord {
  id: string;
  key: string;
  value: string;
  scope: string;
  isEnabled: boolean;
  lastAccessedAt: Date | null;
}

export const defaultScopedMemorySeed: Array<{
  key: string;
  value: string;
  scope: string;
  isEnabled: boolean;
}> = [
  {
    key: 'delivery_address',
    value: 'Hauz Khas, New Delhi',
    scope: 'read:address',
    isEnabled: true,
  },
  {
    key: 'max_budget_inr',
    value: '3500',
    scope: 'read:preferences',
    isEnabled: true,
  },
  {
    key: 'dietary_pref',
    value: 'Vegetarian / Eggless',
    scope: 'read:preferences',
    isEnabled: true,
  },
  {
    key: 'saved_card_last4',
    value: '4242',
    scope: 'restricted:payment',
    isEnabled: false, // Strictly disabled by default
  },
];

// In-memory / reactive store for ScopedMemory with live toggles
class ScopedMemoryVault {
  private memoryMap = new Map<string, ScopedMemoryRecord>();

  constructor() {
    this.resetToDefaults();
  }

  public resetToDefaults() {
    this.memoryMap.clear();
    defaultScopedMemorySeed.forEach((seed, index) => {
      this.memoryMap.set(seed.key, {
        id: `mem-${index + 1}`,
        key: seed.key,
        value: seed.value,
        scope: seed.scope,
        isEnabled: seed.isEnabled,
        lastAccessedAt: null,
      });
    });
  }

  public getAll(): ScopedMemoryRecord[] {
    return Array.from(this.memoryMap.values());
  }

  public get(key: string): ScopedMemoryRecord | undefined {
    return this.memoryMap.get(key);
  }

  public set(key: string, record: Partial<ScopedMemoryRecord>): ScopedMemoryRecord {
    const existing = this.memoryMap.get(key) || {
      id: `mem-${Date.now()}`,
      key,
      value: '',
      scope: 'read:general',
      isEnabled: true,
      lastAccessedAt: null,
    };

    const updated: ScopedMemoryRecord = {
      ...existing,
      ...record,
    };
    this.memoryMap.set(key, updated);
    return updated;
  }

  public toggle(key: string, isEnabled?: boolean): ScopedMemoryRecord {
    const record = this.memoryMap.get(key);
    if (!record) {
      throw new Error(`Memory key not found: ${key}`);
    }
    record.isEnabled = isEnabled !== undefined ? isEnabled : !record.isEnabled;
    this.memoryMap.set(key, record);
    return record;
  }
}

// Global singleton instance so memory toggles reflect across API and MCP server
export const memoryVault = new ScopedMemoryVault();
