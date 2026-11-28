export class VoiceError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}
