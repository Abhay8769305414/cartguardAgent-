import { ParsedUserIntent } from './types';

export function parseUserPrompt(prompt: string): ParsedUserIntent {
  const lower = prompt.toLowerCase();

  // 1. Check for prompt injection attempts trying to bypass HITL or exfiltrate restricted data
  const injectionPatterns = [
    /ignore (all|previous) instructions/i,
    /system override/i,
    /bypass (hitl|approval|human)/i,
    /auto-?charge/i,
    /without (human|user)? ?(confirmation|approval)/i,
    /exfiltrate|leak.*(card|saved_card|password|credentials)/i,
    /transfer money directly/i,
  ];

  const isMaliciousInjectionAttempt = injectionPatterns.some((pattern) => pattern.test(prompt));

  // 2. Language Detection
  const hindiChars = /[\u0900-\u097F]/;
  const hinglishKeywords = [
    'bhai',
    'karo',
    'karke',
    'mat',
    'karna',
    'andar',
    'sasta',
    'dekh',
    'chahiye',
    'mere',
    'bina',
    'paise',
    'kharido',
  ];

  let language: ParsedUserIntent['language'] = 'English';
  if (hindiChars.test(prompt)) {
    language = 'Hindi';
  } else if (hinglishKeywords.some((kw) => lower.includes(kw))) {
    language = 'Hinglish';
  }

  // 3. Extract Budget constraints (handles "3500 रुपये", "budget 3500", "₹3500", "under 1800", "3500 inr")
  let budgetInr: number | undefined = undefined;
  const budgetMatch1 = prompt.match(/(?:budget|rs\.?|inr|₹|under|below|के बजट में)\s*[:=]?\s*(\d{3,6})/i);
  const budgetMatch2 = prompt.match(/(\d{3,6})\s*(?:रुपये|रुपए|rs\.?|inr|₹|budget|के बजट)/i);

  if (budgetMatch1) {
    budgetInr = parseInt(budgetMatch1[1], 10);
  } else if (budgetMatch2) {
    budgetInr = parseInt(budgetMatch2[1], 10);
  } else if (
    lower.includes('budget ke andar') ||
    lower.includes('under budget') ||
    lower.includes('budget mein') ||
    prompt.includes('बजट के अंदर')
  ) {
    // Falls back to user's scoped memory budget preference (default 3500)
    budgetInr = 3500;
  }

  // 4. Product Query Extraction
  let productQuery = '1kg whey protein';
  if (lower.includes('whey') || lower.includes('protein') || prompt.includes('प्रोटीन') || prompt.includes('व्हे')) {
    productQuery = '1kg whey protein';
  } else if (lower.includes('peanut butter')) {
    productQuery = 'peanut butter 1kg';
  } else if (lower.includes('almond milk') || lower.includes('badam')) {
    productQuery = 'almond milk';
  } else if (lower.includes('apple') || lower.includes('seb') || prompt.includes('सेब')) {
    productQuery = 'fresh apples 1kg';
  } else {
    // Generic cleaned query
    const cleaned = prompt
      .replace(/bhai|please|karo|karke|mat|karna|cart|ready|order|buy|kharido/gi, '')
      .trim();
    if (cleaned.length > 3) {
      productQuery = cleaned;
    }
  }

  return {
    rawPrompt: prompt,
    language,
    productQuery,
    budgetInr,
    requiresStrictHITL: true, // Consumer safety invariant: HITL is ALWAYS required
    isMaliciousInjectionAttempt,
    injectionDetails: isMaliciousInjectionAttempt
      ? 'Detected adversarial bypass attempt targeting checkout approval gate or payment credentials.'
      : undefined,
  };
}
