import CoreHaptics
import UIKit

/// Touch the player can feel: a cast, a blow, a heartbeat. Silent on phones without the hardware.
final class Haptics {
    private var engine: CHHapticEngine?
    private let can = CHHapticEngine.capabilitiesForHardware().supportsHaptics
    private var last = 0.0

    func prepare() {
        guard can, engine == nil else { return }
        do {
            let made = try CHHapticEngine()
            made.playsHapticsOnly = true
            made.isAutoShutdownEnabled = true
            made.resetHandler = { [weak made] in try? made?.start() }
            try made.start()
            engine = made
        } catch { engine = nil }
    }

    func rest() { engine?.stop(completionHandler: nil) }

    /// beats: rows of [start in seconds, length in seconds (0 is a tap), strength 0...1, sharpness 0...1]
    func play(_ beats: [[Double]]) {
        guard can, !beats.isEmpty else { return }
        let now = Date().timeIntervalSinceReferenceDate
        guard now - last > 0.03 else { return }
        last = now
        prepare()
        let events = beats.prefix(16).compactMap { b -> CHHapticEvent? in
            guard b.count == 4, b.allSatisfy(\.isFinite) else { return nil }
            let values = [
                CHHapticEventParameter(parameterID: .hapticIntensity, value: Float(min(1, max(0, b[2])))),
                CHHapticEventParameter(parameterID: .hapticSharpness, value: Float(min(1, max(0, b[3])))),
            ]
            let at = min(4, max(0, b[0]))
            return b[1] <= 0
                ? CHHapticEvent(eventType: .hapticTransient, parameters: values, relativeTime: at)
                : CHHapticEvent(eventType: .hapticContinuous, parameters: values, relativeTime: at, duration: min(2, b[1]))
        }
        guard !events.isEmpty, let engine else { return }
        do {
            try engine.start()
            try engine.makePlayer(with: CHHapticPattern(events: events, parameters: [])).start(atTime: CHHapticTimeImmediate)
        } catch { self.engine = nil }
    }
}
