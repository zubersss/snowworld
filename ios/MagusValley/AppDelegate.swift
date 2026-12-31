import AVFAudio
import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // The game's sound keeps quiet when the ring switch is off, and never stops the player's own music.
        try? AVAudioSession.sharedInstance().setCategory(.ambient, mode: .default)
        return true
    }

    func application(_ application: UIApplication, configurationForConnecting session: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        UISceneConfiguration(name: "Default", sessionRole: session.role)
    }
}

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?
    private var game: GameViewController? { window?.rootViewController as? GameViewController }

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options: UIScene.ConnectionOptions) {
        guard let scene = scene as? UIWindowScene else { return }
        let window = UIWindow(windowScene: scene)
        window.backgroundColor = GameViewController.ink
        #if DEBUG
        // The shop's tests run inside the app and need no valley.
        window.rootViewController = NSClassFromString("XCTestCase") == nil ? GameViewController() : UIViewController()
        #else
        window.rootViewController = GameViewController()
        #endif
        window.makeKeyAndVisible()
        self.window = window
    }

    func sceneDidBecomeActive(_ scene: UIScene) { game?.setActive(true) }
    func sceneWillResignActive(_ scene: UIScene) { game?.setActive(false) }
    func sceneDidEnterBackground(_ scene: UIScene) { game?.enterBackground() }
}
