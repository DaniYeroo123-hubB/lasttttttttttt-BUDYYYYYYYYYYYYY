export type LogLevel = 'info' | 'warn' | 'error' | 'metric';
export type LogCategory = 'system' | 'alarm' | 'clock' | 'stopwatch' | 'timer' | 'settings' | 'performance';

export interface LogEntry {
  id: string;
  timestamp: string; // ISO string
  level: LogLevel;
  category: LogCategory;
  message: string;
  details?: string;
  durationMs?: number; // Optional performance metric
}

const STORAGE_KEY = 'dy_clock_system_logs';
const MAX_LOGS = 120; // Ring buffer threshold

class OfflineLogger {
  private logs: LogEntry[] = [];
  private timers: Map<string, number> = new Map();

  constructor() {
    this.loadLogs();
    this.setupGlobalHandlers();
    this.info('system', 'Offline Local Logger initialized successfully');
  }

  private loadLogs() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        this.logs = JSON.parse(stored);
      } else {
        this.logs = [];
      }
    } catch (e) {
      this.logs = [];
      // Don't call error() here to prevent infinite loop
      console.error('Failed to load local logs:', e);
    }
  }

  private saveLogs() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.logs));
    } catch (e) {
      console.error('Failed to save local logs:', e);
    }
  }

  private addLog(level: LogLevel, category: LogCategory, message: string, details?: any, durationMs?: number) {
    const entryDetails = details 
      ? (typeof details === 'object' ? JSON.stringify(details, null, 2) : String(details))
      : undefined;

    const newEntry: LogEntry = {
      id: `log-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      timestamp: new Date().toISOString(),
      level,
      category,
      message,
      details: entryDetails,
      durationMs
    };

    // Unshift to keep newest first, or push and slice. Let's keep newest first so standard displays render instantly.
    this.logs.unshift(newEntry);

    // Ring-buffer constraint
    if (this.logs.length > MAX_LOGS) {
      this.logs = this.logs.slice(0, MAX_LOGS);
    }

    this.saveLogs();

    // Print to developer console for seamless local workflow
    const consoleMsg = `[DY-CLOCK] [${level.toUpperCase()}] [${category.toUpperCase()}] ${message}`;
    if (level === 'error') {
      console.error(consoleMsg, details || '');
    } else if (level === 'warn') {
      console.warn(consoleMsg, details || '');
    } else if (level === 'metric') {
      console.info(`${consoleMsg} (${durationMs}ms)`, details || '');
    } else {
      console.log(consoleMsg, details || '');
    }
  }

  public info(category: LogCategory, message: string, details?: any) {
    this.addLog('info', category, message, details);
  }

  public warn(category: LogCategory, message: string, details?: any) {
    this.addLog('warn', category, message, details);
  }

  public error(category: LogCategory, message: string, details?: any) {
    this.addLog('error', category, message, details);
  }

  public metric(category: LogCategory, message: string, durationMs: number, details?: any) {
    this.addLog('metric', category, message, details, durationMs);
  }

  // Performance timer helpers
  public time(label: string) {
    this.timers.set(label, performance.now());
  }

  public timeEnd(label: string, category: LogCategory = 'performance', messagePrefix: string = 'Execution time') {
    const start = this.timers.get(label);
    if (start === undefined) {
      this.warn('system', `Timer for label "${label}" does not exist`);
      return;
    }
    const end = performance.now();
    const duration = Math.round((end - start) * 100) / 100;
    this.timers.delete(label);
    this.metric(category, `${messagePrefix} [${label}]`, duration);
    return duration;
  }

  public getLogs(): LogEntry[] {
    return this.logs;
  }

  public clearLogs() {
    this.logs = [];
    this.saveLogs();
    this.info('system', 'System logs buffer manually cleared by user');
  }

  private setupGlobalHandlers() {
    if (typeof window === 'undefined') return;

    window.addEventListener('error', (event) => {
      this.error('system', `Unhandled exception: ${event.message}`, {
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
        errorStack: event.error?.stack
      });
    });

    window.addEventListener('unhandledrejection', (event) => {
      this.error('system', `Unhandled Promise Rejection: ${event.reason}`, {
        reason: event.reason?.stack || event.reason
      });
    });
  }
}

export const logger = new OfflineLogger();
