const SENDER_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 ]{1,9}[A-Za-z0-9]$/;
const SENDER_ID_SUFFIX = /\n\nSender ID: ([A-Za-z0-9][A-Za-z0-9 ]{1,9}[A-Za-z0-9])$/;

export function isValidSmsSenderId(value: string) {
  return SENDER_ID_PATTERN.test(value.trim());
}

export function splitSmsSenderId(value: string) {
  const match = SENDER_ID_SUFFIX.exec(value);
  if (!match || match.index === undefined || !isValidSmsSenderId(match[1])) {
    return { message: value, senderId: "" };
  }

  return {
    message: value.slice(0, match.index),
    senderId: match[1].trim(),
  };
}
