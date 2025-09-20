/**
 * Retry helper with exponential backoff for handling rate limits
 */

export interface RetryOptions {
  maxAttempts?: number;
  baseDelay?: number;
  maxDelay?: number;
  backoffMultiplier?: number;
}

export class RetryError extends Error {
  constructor(
    message: string,
    public lastError: Error,
    public attempts: number
  ) {
    super(message);
    this.name = 'RetryError';
  }
}

export async function retryWithBackoff<T>(
  fn: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const {
    maxAttempts = 3,
    baseDelay = 1000,
    maxDelay = 10000,
    backoffMultiplier = 2,
  } = options;

  let lastError: Error;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));

      // Don't retry if it's the last attempt
      if (attempt === maxAttempts) {
        break;
      }

      // Check if error is retryable (rate limit, timeout, network error)
      if (!isRetryableError(lastError)) {
        throw lastError;
      }

      // Calculate delay with exponential backoff
      const delay = Math.min(
        baseDelay * Math.pow(backoffMultiplier, attempt - 1),
        maxDelay
      );

      console.log(
        `🔄 Attempt ${attempt} failed, retrying in ${delay}ms...`,
        lastError.message
      );

      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  throw new RetryError(
    `Failed after ${maxAttempts} attempts`,
    lastError!,
    maxAttempts
  );
}

function isRetryableError(error: Error): boolean {
  const message = error.message.toLowerCase();

  // Rate limiting errors
  if (message.includes('429') || message.includes('too many requests')) {
    return true;
  }

  // Network timeout errors
  if (message.includes('timeout') || message.includes('network')) {
    return true;
  }

  // Temporary server errors
  if (
    message.includes('502') ||
    message.includes('503') ||
    message.includes('504')
  ) {
    return true;
  }

  // Biconomy specific errors that might be temporary
  if (message.includes('bundler') || message.includes('paymaster')) {
    return true;
  }

  return false;
}

export function isRateLimitError(error: Error): boolean {
  const message = error.message.toLowerCase();
  return message.includes('429') || message.includes('too many requests');
}

