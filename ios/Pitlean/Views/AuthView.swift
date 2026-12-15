import SwiftUI

/// Sign in / create account, like pitlean.com: email code to sign up, then username + password.
struct AuthView: View {
    @EnvironmentObject var session: SessionModel

    enum Step { case signIn, email(reset: Bool), code(reset: Bool) }
    @State private var step: Step = .signIn
    @State private var who = ""
    @State private var pass = ""
    @State private var pass2 = ""
    @State private var email = ""
    @State private var code = ""
    @State private var uname = ""
    @State private var err = ""
    @State private var busy = false

    var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                Image("Logo").resizable().scaledToFit().frame(width: 96).clipShape(RoundedRectangle(cornerRadius: 22)).padding(.top, 50)
                Text("PITLEAN").font(PL.head(40)).tracking(3).foregroundStyle(PL.ink)
                content
                if !err.isEmpty { Text(err).font(PL.body(14)).foregroundStyle(PL.acc).multilineTextAlignment(.center) }
            }
            .padding(.horizontal, 24)
            .frame(maxWidth: 460)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(RadialGradient(colors: [Color(hex: 0x1a0b0d), PL.bg], center: .top, startRadius: 0, endRadius: 520).ignoresSafeArea())
        .disabled(busy)
        .overlay { if busy { ProgressView().tint(.white) } }
    }

    @ViewBuilder private var content: some View {
        switch session.phase {
        case .needsPassword:
            title("Set your password", "At least 8 characters.")
            field("Password", text: $pass, secure: true, content: .newPassword)
            field("Repeat password", text: $pass2, secure: true, content: .newPassword)
            Button("Continue") { run { try await session.setPassword(pass, repeat: pass2) } }.buttonStyle(PrimaryButton())
        case .needsUsername:
            title("Pick a username", "Other riders see you as @username. 3-20 letters, numbers, dot or underscore.")
            field("Username", text: $uname, content: .username)
            Button("Continue") { run { try await session.chooseUsername(uname) } }.buttonStyle(PrimaryButton())
        default:
            switch step {
            case .signIn:
                title("Sign in", "Use your email or username and your password.")
                field("Email or username", text: $who, content: .username)
                field("Password", text: $pass, secure: true, content: .password)
                Button("Sign in") { run { try await session.signIn(who: who, password: pass) } }.buttonStyle(PrimaryButton())
                Button("Forgot password?") { email = who.contains("@") ? who : ""; go(.email(reset: true)) }.font(PL.body(15)).foregroundStyle(PL.mut)
                Button { go(.email(reset: false)) } label: { Text("New here? ").foregroundStyle(PL.mut) + Text("Create account").bold().foregroundStyle(PL.ink) }.font(PL.body(15))
            case .email(let reset):
                title(reset ? "Reset password" : "Create account", reset ? "We will email you a code to set a new password." : "Enter your email. We will send you a sign-up code.")
                field("Email", text: $email, content: .emailAddress, keyboard: .emailAddress)
                Button("Send code") { run { try await session.sendCode(email: email, create: !reset); go(.code(reset: reset)) } }.buttonStyle(PrimaryButton())
                Button(reset ? "Back to sign in" : "Have an account? Sign in") { go(.signIn) }.font(PL.body(15)).foregroundStyle(PL.mut)
            case .code(let reset):
                title("Check your email", "Enter the 6-digit code we sent to \(email).")
                field("Code", text: $code, content: .oneTimeCode, keyboard: .numberPad)
                Button("Continue") { run { try await session.verify(email: email, code: code, thenSetPassword: true) } }.buttonStyle(PrimaryButton())
                Button("Send a new code") { run { try await session.sendCode(email: email, create: !reset); err = "New code sent." } }.font(PL.body(15)).foregroundStyle(PL.mut)
                Button("Back") { go(.email(reset: reset)) }.font(PL.body(15)).foregroundStyle(PL.mut)
            }
        }
    }

    private func go(_ s: Step) { err = ""; code = ""; step = s }

    private func run(_ f: @escaping () async throws -> Void) {
        err = ""; busy = true
        Task {
            do { try await f() } catch { err = friendly(error) }
            busy = false
        }
    }

    private func title(_ t: String, _ s: String) -> some View {
        VStack(spacing: 6) {
            Text(t).font(PL.head(28)).foregroundStyle(PL.ink)
            Text(s).font(PL.body(15)).foregroundStyle(PL.mut).multilineTextAlignment(.center)
        }.padding(.bottom, 4)
    }

    private func field(_ label: String, text: Binding<String>, secure: Bool = false, content: UITextContentType? = nil, keyboard: UIKeyboardType = .default) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label.uppercased()).font(PL.cond(13)).tracking(1.5).foregroundStyle(PL.mut)
            Group {
                if secure { SecureField("", text: text) } else { TextField("", text: text) }
            }
            .textContentType(content)
            .keyboardType(keyboard)
            .textInputAutocapitalization(.never)
            .autocorrectionDisabled()
            .font(PL.body(17))
            .foregroundStyle(PL.ink)
            .padding(.horizontal, 14).frame(height: 50)
            .background(Color.white.opacity(0.06), in: RoundedRectangle(cornerRadius: 12))
            .overlay(RoundedRectangle(cornerRadius: 12).stroke(PL.line))
        }
    }
}
