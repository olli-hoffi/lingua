/** Minimal record-and-play wrapper around MediaRecorder for speaking practice. */
export class Recorder {
  private mediaRecorder: MediaRecorder | null = null
  private chunks: Blob[] = []
  private stream: MediaStream | null = null

  async start(): Promise<void> {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true })
    this.chunks = []
    this.mediaRecorder = new MediaRecorder(this.stream)
    this.mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) this.chunks.push(e.data)
    }
    this.mediaRecorder.start()
  }

  stop(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const recorder = this.mediaRecorder
      if (!recorder) {
        reject(new Error('not recording'))
        return
      }
      recorder.onstop = () => {
        this.stream?.getTracks().forEach((t) => t.stop())
        this.stream = null
        this.mediaRecorder = null
        resolve(new Blob(this.chunks, { type: recorder.mimeType || 'audio/mp4' }))
      }
      recorder.stop()
    })
  }

  get recording(): boolean {
    return this.mediaRecorder?.state === 'recording'
  }
}
