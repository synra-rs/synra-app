//! Use the platform's real chord parser, policy, rate limit and key ordering. The runner
//! records X11 commands in memory on every OS. It never launches a program or emits input.
use parking_lot::Mutex;
use std::sync::Arc;
use synra_platform::{CommandPlatform, CommandRunner, Desktop, PlatformError, Policies};

#[derive(Clone, Default)]
pub(super) struct Keyboard(Arc<Mutex<Vec<String>>>);

impl Keyboard {
    pub(super) fn platform(&self, allowed: bool) -> Arc<CommandPlatform> {
        Arc::new(
            CommandPlatform::with(Desktop::Linux, Box::new(self.clone()))
                .with_policies(Policies::new().with_simulate_keys(allowed)),
        )
    }

    pub(super) fn assert_copy(&self) {
        let commands = std::mem::take(&mut *self.0.lock());
        assert_eq!(
            commands,
            [
                "keydown -- Control_L",
                "keydown -- c",
                "keyup -- c",
                "keyup -- Control_L",
            ]
        );
    }

    pub(super) fn assert_idle(&self) {
        assert!(self.0.lock().is_empty(), "unexpected keyboard input");
    }
}

impl CommandRunner for Keyboard {
    fn is_available(&self) -> bool {
        true
    }

    fn run(
        &self,
        program: &str,
        arguments: &[&str],
        input: Option<&str>,
    ) -> Result<String, PlatformError> {
        assert_eq!(program, "xdotool");
        assert!(input.is_none());
        if arguments != ["getdisplaygeometry"] {
            self.0.lock().push(arguments.join(" "));
        }
        Ok(String::new())
    }
}
