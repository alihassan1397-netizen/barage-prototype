import Foundation
import Supabase

/// Sign up / sign in, the same way pitlean.com does it:
/// sign up = email + 6-digit code, then username + password. Sign in = email OR username + password.
@MainActor
final class SessionModel: ObservableObject {
    enum Phase: Equatable { case loading, signedOut, needsPassword, needsUsername, ready }

    @Published var phase: Phase = .loading
    @Published var userId: UUID?
    @Published var email: String = ""
    @Published var username: String = ""

    private var auth: AuthClient { Backend.client.auth }

    func boot() async {
        do {
            let s = try await auth.session
            await afterSignIn(s.user)
        } catch {
            phase = .signedOut
        }
    }

    private func afterSignIn(_ user: User, newPassword: Bool = false) async {
        userId = user.id
        email = user.email ?? ""
        if newPassword { phase = .needsPassword; return }
        do {
            if let name = try await profileName(user.id) { username = name; phase = .ready }
            else { phase = .needsUsername }
        } catch {
            phase = .signedOut
        }
    }

    private struct ProfileRow: Decodable { let username: String }
    private struct IdRow: Decodable { let id: UUID }
    private struct NewProfile: Encodable { let id: UUID; let username: String }

    func profileName(_ id: UUID) async throws -> String? {
        let rows: [ProfileRow] = try await Backend.client.from("profiles").select("username")
            .eq("id", value: id.uuidString).limit(1).execute().value
        return rows.first?.username
    }

    // MARK: sign in

    func signIn(who: String, password: String) async throws {
        let w = who.trimmingCharacters(in: .whitespaces)
        guard !w.isEmpty, !password.isEmpty else { throw PLError.msg("Enter your email or username and your password.") }
        var mail = w.lowercased()
        if !w.contains("@") {
            let found: String? = try await Backend.client.rpc("login_email", params: ["u": normUser(w), "pw": password]).execute().value
            guard let f = found else { throw PLError.msg("That username or password is not right.") }
            mail = f
        }
        let s = try await auth.signIn(email: mail, password: password)
        await afterSignIn(s.user)
    }

    // MARK: email code (sign up, reset password, delete account)

    func sendCode(email: String, create: Bool) async throws {
        let e = email.trimmingCharacters(in: .whitespaces).lowercased()
        guard e.contains("@"), e.contains(".") else { throw PLError.msg("Enter a valid email.") }
        try await auth.signInWithOTP(email: e, shouldCreateUser: create)
    }

    /// Checks the code. After sign-up or reset the rider sets a password next.
    func verify(email: String, code: String, thenSetPassword: Bool) async throws {
        let r = try await auth.verifyOTP(email: email.trimmingCharacters(in: .whitespaces).lowercased(),
                                         token: code.trimmingCharacters(in: .whitespaces), type: .email)
        await afterSignIn(r.user, newPassword: thenSetPassword)
    }

    func setPassword(_ p: String, repeat p2: String) async throws {
        guard p.count >= 8 else { throw PLError.msg("Use at least 8 characters for the password.") }
        guard p == p2 else { throw PLError.msg("The passwords do not match.") }
        try await auth.update(user: UserAttributes(password: p))
        if let id = userId, let name = try await profileName(id) { username = name; phase = .ready }
        else { phase = .needsUsername }
    }

    func normUser(_ s: String) -> String {
        s.trimmingCharacters(in: .whitespaces).lowercased().replacingOccurrences(of: "@", with: "")
    }

    func usernameFree(_ name: String) async throws -> Bool {
        let rows: [IdRow] = try await Backend.client.from("profiles").select("id").eq("username", value: name).limit(1).execute().value
        return rows.isEmpty
    }

    func chooseUsername(_ raw: String) async throws {
        let name = normUser(raw)
        guard name.range(of: "^[a-z0-9_.]{3,20}$", options: .regularExpression) != nil else {
            throw PLError.msg("3 to 20 characters: letters, numbers, dot or underscore.")
        }
        guard let id = userId else { throw PLError.msg("Sign in again.") }
        guard try await usernameFree(name) else { throw PLError.msg("@\(name) is taken. Try another.") }
        try await Backend.client.from("profiles").insert(NewProfile(id: id, username: name)).execute()
        username = name
        phase = .ready
    }

    func signOut() async {
        try? await auth.signOut()
        userId = nil; username = ""; email = ""
        phase = .signedOut
    }

    /// Needs a fresh email code (the server checks it was used in the last 10 minutes).
    func deleteAccount(code: String) async throws {
        _ = try await auth.verifyOTP(email: email, token: code.trimmingCharacters(in: .whitespaces), type: .email)
        try await Backend.client.rpc("delete_my_account").execute()
        try? await auth.signOut()
        userId = nil; username = ""
        phase = .signedOut
    }
}
