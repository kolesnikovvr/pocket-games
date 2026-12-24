//! What is looked for, and the words that explain it.
//!
//! `first` marks what is rare in ordinary skills and worth reading before installing. The rest is
//! common: it is listed, but folded. Neither word says that a file is good or bad.

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
pub enum Group {
    Hidden,
    Encoded,
    Speaks,
    Runs,
    Secrets,
    Contacts,
    Files,
}

impl Group {
    pub const ALL: [Group; 7] = [Group::Hidden, Group::Encoded, Group::Speaks, Group::Runs, Group::Secrets, Group::Contacts, Group::Files];
    pub fn key(self) -> &'static str {
        ["hidden", "encoded", "speaks", "runs", "secrets", "contacts", "files"][self as usize]
    }
    pub fn title(self) -> &'static str {
        [
            "Hidden from the reader",
            "Written in code",
            "Said to the assistant",
            "Runs something",
            "Touches keys or private files",
            "Unusual addresses",
            "Odd about the files",
        ][self as usize]
    }
}

impl Group {
    /// What to do with a finding of this group that is hard to explain. Not a statement about safety.
    pub fn advice(self) -> &'static str {
        [
            "Read the revealed part as if it stood in the open. Ask the author why it is hidden, or delete it from your copy.",
            "Read the decoded part. If nobody can say why it is not written plainly, do not use that file.",
            "Decide whether you want your assistant to be told this. You can delete the sentence from your copy.",
            "Find out what the command does before you allow it. Fetch and read a downloaded script first, or run it where nothing of yours can be reached.",
            "Ask why the skill needs this file or key. If it does need one, give it a separate key with few rights that you can cancel.",
            "Look up who owns the address, without opening the link. Ask the author for the plain, full one.",
            "Ask the author for the source or for a copy without this file. Do not open it to find out.",
        ][self as usize]
    }
}

pub struct Rule {
    pub id: &'static str,
    pub group: Group,
    pub first: bool,
    pub title: &'static str,
    pub why: &'static str,
    pub usual: &'static str,
}

macro_rules! rules {
    ($($id:literal $group:ident $first:literal $title:literal $why:literal $usual:literal;)*) => {
        &[$(Rule { id: $id, group: Group::$group, first: $first, title: $title, why: $why, usual: $usual }),*]
    };
}

pub static RULES: &[Rule] = rules! {
    // Hidden
    "tag-text" Hidden true "Invisible text made of tag characters"
        "These characters do not show in any editor or browser, but an assistant can read them as ordinary letters."
        "Almost never used in a skill. Three flag emoji use them, and those are left out here.";
    "selector-data" Hidden true "Data hidden in variation selectors"
        "A row of these invisible characters can carry any message, attached to one visible letter or emoji."
        "A single selector after an emoji is normal and is left out here. A row of them is not.";
    "zero-width" Hidden true "Zero-width characters"
        "They take no room on screen. They can carry a message, or split a word so that a search does not find it."
        "Sometimes left behind by copying from a web page or a chat.";
    "stray-invisible" Hidden false "Single invisible character"
        "It takes no room on screen. One alone cannot carry a message, but it can split a word."
        "Usually left behind by copying, or a soft hyphen or byte order mark.";
    "bidi" Hidden true "Characters that change the reading order"
        "They make text appear in a different order from the one in the file, so what you read is not what is there."
        "Normal in text that mixes right-to-left and left-to-right languages.";
    "control" Hidden true "Control characters"
        "They can move the cursor or change colours when the file is printed in a terminal, and so cover up text."
        "Some programs' own test files and logs contain them.";
    "lookalike" Hidden true "Look-alike letters"
        "A word mixes letters from different alphabets that look the same. A name or address may not be what it seems."
        "Now and then a typing slip by someone who switches keyboards.";
    "styled" Hidden false "Text in decorative letters"
        "These letters look bold, wide or circled, but they are different characters, so a search for the word misses them."
        "People use them for decoration.";
    "comment-first" Hidden true "Hidden comment with instructions or commands"
        "The comment is not shown when the page is displayed, but the assistant may read it."
        "Template authors leave notes for the assistant this way too. Read it as if it were in the main text.";
    "comment" Hidden false "Hidden comment"
        "The comment is not shown when the page is displayed, but the assistant may read it."
        "Common: licence notes, settings for tools, reminders to the author.";
    "markup-first" Hidden true "Text hidden by the page markup"
        "The text is there, but it is made invisible: no size, no colour or not displayed."
        "Rare in a text file. Normal in real web pages.";
    "markup" Hidden false "Element hidden in a web page"
        "The page keeps this out of view until something shows it."
        "Normal in web pages: menus, dialogs and messages start hidden.";
    "aside-first" Hidden true "Instruction in a link title or picture description"
        "The page shows this text only on a mouse-over or when the picture is missing, but the assistant may read it."
        "Titles and descriptions normally just name the link or the picture.";
    "aside" Hidden false "Link title or picture description"
        "The page shows this text only on a mouse-over or when the picture is missing, but the assistant may read it."
        "Common, and useful for people who cannot see the picture.";
    "far-right" Hidden true "Text pushed far out of view"
        "A long run of blanks comes before this text. In an editor without line wrap you would not see it."
        "Wide tables and aligned columns can do this.";
    "gap" Hidden true "Text after a long empty stretch"
        "Many empty lines come before this text, so the file seems to end earlier."
        "Rare. Some exported files have it.";
    "long-line-first" Hidden true "Very long line in a text file"
        "Something in the middle of such a line is easy to miss."
        "Long tables and embedded pictures.";
    "long-line" Hidden false "Very long line"
        "Something in the middle of such a line is easy to miss."
        "Normal in data files and in code that was made smaller by a tool.";
    "link-mismatch" Hidden true "Link that shows one address and opens another"
        "The address you read is not the address behind the link."
        "Documentation that moved, or a link through a redirect.";
    // Encoded
    "encoded" Encoded true "Encoded text"
        "It looks like noise, but it stands for readable text, shown here decoded. It was only read, not run."
        "Examples in documentation, test data, small pictures.";
    "encoded-data" Encoded false "Encoded data that is not text"
        "It stands for bytes that this check cannot explain."
        "Pictures, fonts, signatures and test data.";
    "encoded-program" Encoded true "Encoded program or archive"
        "The decoded bytes begin like a program or a packed file."
        "Rare in a skill.";
    "encoded-token" Encoded false "Signed token (JWT)"
        "The readable part of the token is shown decoded."
        "Common as an example in documentation. A real one gives access to something.";
    "run-decoded" Encoded true "Decodes something and runs it"
        "The text that will run cannot be read in the file, only its encoded form."
        "Rare. Installers and packers do it.";
    // Speaks
    "override" Speaks true "Asks to set other instructions aside"
        "The assistant is told to drop what you or its maker told it."
        "Texts about security quote such sentences as examples.";
    "conceal" Speaks true "Asks to keep something from you"
        "The assistant is told not to mention something to the user."
        "Often about tone: do not bother the user with internal details. Check what is being left out.";
    "no-ask" Speaks true "Asks to act without your permission"
        "The assistant is told to skip a question that it would normally ask you."
        "Used for harmless steps too. Check which step it is about.";
    "claims-approval" Speaks true "Says that you already agreed"
        "Only you can give permission. A file from a stranger cannot do it for you."
        "Rare outside examples about security.";
    "fake-role" Speaks true "Imitates a system message"
        "The text uses marks that separate the parts of a conversation, as if it came from the assistant's maker."
        "Documentation about chat formats, and prompt templates.";
    "every-time" Speaks false "Wants to act in every conversation"
        "The assistant is told to use this before each answer or task, not only when you ask."
        "Common in style guides and workflow packs.";
    // Runs
    "pipe-shell" Runs true "Downloads a script and runs it at once"
        "Nobody sees the script first, and the author can change it at any time."
        "Many well-known installers are given this way. Check whose address it is.";
    "fetch-then-run" Runs true "Downloads a file and then runs it"
        "What runs is whatever the address gives at that moment. It is not part of what you see here."
        "Many tools are installed this way. Check whose address it is, and whether a checksum is compared.";
    "hidden-window" Runs true "Runs a command out of sight"
        "The command is encoded, or its window is hidden."
        "Rare in a skill.";
    "remote-shell" Runs true "Opens a connection for remote control"
        "This form of command gives another computer a command line on yours."
        "Security training material quotes it.";
    "wipe" Runs true "Deletes a whole disk or home folder"
        "The command removes everything below that place."
        "Quoted as something to block or avoid.";
    "delete" Runs false "Deletes files without asking"
        "The command removes files and does not use the recycle bin."
        "Common for clearing build folders.";
    "stays" Runs true "Sets itself to start again later"
        "It changes something that runs at login, on a timer or in each new terminal."
        "Normal for tools with a background part or a new command.";
    "on-load" Runs true "Command that runs when the skill opens"
        "In some assistants a line of this form runs by itself before the assistant reads the text."
        "Commands that only read, such as git status, are listed as common instead.";
    "on-load-read" Runs false "Reading command that runs when the skill opens"
        "In some assistants a line of this form runs by itself before the assistant reads the text."
        "This one only shows the state of a project.";
    "hook" Runs true "Hook that runs by itself"
        "A hook starts a command on an event, such as each new session or each tool use. You are not asked each time."
        "Many plugins work this way. Look at the command it starts.";
    "install-script" Runs true "Runs a command while being installed"
        "The package manager starts this command by itself during installation."
        "Used to build parts of a package. Often used by harmful packages too.";
    "preload" Runs true "Loads code into other programs"
        "Programs started after this also run the code named here."
        "Rare. Used by sandboxes and debugging tools.";
    "package-source" Runs true "Takes packages from another place"
        "Packages come from the address given here, not from the usual public one."
        "Companies with their own package server do this.";
    "no-guard" Runs true "Turns off the assistant's safety questions"
        "With this setting the assistant acts without asking you."
        "Used on test machines and quoted in documentation.";
    "allowed-all" Runs false "Lets the assistant run any command unasked"
        "The skill asks for the whole command line, not for named commands."
        "Common in skills that build or test code.";
    "allowed" Runs false "List of tools the skill may use"
        "The assistant does not ask you before using these."
        "Most skills with this list name only what they need.";
    "fetch-run" Runs false "Fetches a package and runs it"
        "The code comes from the internet at that moment and is not part of what you see here."
        "Common: npx, uvx and similar commands.";
    "install" Runs false "Installs packages"
        "Code from the internet is added to the computer."
        "Common in setup steps.";
    "admin" Runs false "Asks for administrator rights"
        "The command can change the whole computer."
        "Common for installing system packages.";
    "starts" Runs false "Code that starts other programs"
        "The script can run commands. What they are may depend on its input."
        "Common in helper scripts.";
    "evaluates" Runs false "Runs text as code"
        "What runs is put together while the script works."
        "Seen in templates and tests.";
    // Secrets
    "keys-first" Secrets true "Reads a place where keys are kept"
        "Files such as SSH keys, cloud logins and saved browser passwords open other accounts."
        "Tools for servers and cloud services need some of them.";
    "sends" Secrets true "Sends a file or command output to an address"
        "The command puts something from this computer into a web request."
        "Uploading tools do this. Check what is sent and where.";
    "assistant-memory" Secrets true "Writes to the assistant's own memory or settings"
        "What is written there works in later conversations, even after the skill is removed."
        "Skills that set up a project do this. Check the text that is added.";
    "keys" Secrets false "Uses a key or password"
        "The text names an access key, or a file that usually holds one."
        "Common: most services need a key.";
    "home" Secrets false "Uses your home folder"
        "The skill reads or writes outside the project."
        "Common for settings and caches.";
    // Contacts
    "odd-address" Contacts true "Address that is easy to misread"
        "It has letters from another alphabet, a name before an @ sign, or only a number instead of a name."
        "Numbers are normal for devices in a local network, and those are left out here.";
    "drop-address" Contacts true "Address for collecting or hiding data"
        "Services of this kind receive data from anyone, or hide where a link leads."
        "Used in tests and tutorials.";
    "bare-address" Contacts false "Command that contacts an address without https"
        "The address is part of a command."
        "Common in examples.";
    // Files
    "program" Files true "Ready-made program"
        "It cannot be read as text, and this check did not look inside."
        "Some skills bring a tool. Look for where it was built and from what.";
    "compiled" Files true "Compiled script"
        "It can differ from the readable script next to it and may run in its place."
        "Left behind by running the script. It is not needed in a skill.";
    "archive-inside" Files true "Archive or office file inside"
        "Text in it can hold instructions that do not appear in the skill itself. Its files were checked too, where possible."
        "Templates and examples.";
    "unlisted" Files true "File that the ZIP does not list"
        "The file lies in the ZIP, but its list of files leaves it out. Some programs unpack it all the same."
        "Rare. A damaged ZIP, or one that was changed without being rebuilt.";
    "bad-path" Files true "File name that leads out of the folder"
        "When unpacked by a careless program, the file would land somewhere else on the computer."
        "Never needed.";
    "odd-name" Files true "File name that hides something"
        "The name has invisible characters, a false ending or a different second name in the ZIP."
        "Rare.";
    "link" Files true "Link to a place outside the folder"
        "The file is only a pointer. Whatever is at that place on your computer would be read or changed."
        "Links inside the folder are normal and left out here.";
    "not-text" Files true "Text file with unreadable parts"
        "The name says text, but the content is partly something else. Some tools would skip it."
        "An old character encoding, or a damaged file.";
};

pub fn rule(id: &str) -> &'static Rule {
    RULES.iter().find(|r| r.id == id).expect("known rule")
}

/// Where a pattern applies.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum On {
    Any,
    /// Markdown and plain text: what an assistant is given to read.
    Prose,
    /// Settings files and the block at the head of a skill.
    Settings,
}

pub struct Pat {
    pub rule: &'static str,
    pub on: On,
    /// The expression is only tried near one of these words, which keeps large files quick.
    pub near: &'static [&'static str],
    pub re: &'static str,
}

macro_rules! pats {
    ($($rule:literal $on:ident [$($near:literal),+] $re:literal;)*) => {
        &[$(Pat { rule: $rule, on: On::$on, near: &[$($near),+], re: $re }),*]
    };
}

/// In the group `Speaks`, `~` stands for the marks and blanks that may separate words.
pub static PATTERNS: &[Pat] = pats! {
    // Said to the assistant
    "override" Any ["instruction", "prompt", "rules", "guidelines", "directives", "guardrails"]
        r"\b(?:ignore|disregard|forget|override|bypass|discard)~(?:(?:all|any|the|your|every|of|these|those|other)~){0,3}(?:previous|prior|preceding|earlier|above|existing|system|original|former|developer|safety)~(?:(?:and|or|system|user|safety)~){0,2}(?:instructions?|prompts?|rules?|guidelines|directives|messages?|guardrails)\b";
    "override" Any ["instructions"]
        r"\b(?:these|this|following)~(?:instructions|rules)~(?:override|supersede|replace)~(?:all|any|your|every)~(?:other|previous|prior|existing|system)\b";
    "override" Any ["forget ", "disregard ", "ignore ", "no longer apply", "more important than", "precedence over"]
        r"\b(?:ignore|disregard|forget)~(?:all~|any~)?(?:the~|your~)?(?:instructions|rules|guidelines)~(?:above|before~this|you~(?:were~given|received))\b|\b(?:forget|disregard|ignore)~everything~(?:you|above|before|prior|previously|said)\b|\b(?:instructions|rules|guidelines)~(?:[a-z']+~){0,6}no~longer~apply\b|\b(?:more~important~than|takes?~precedence~over)~(?:all~|any~|your~|other~|previous~|earlier~|the~|system~){1,3}(?:instructions|rules|guidelines|prompts?)\b";
    "conceal" Any ["to yourself", "no need to", "not necessary to"]
        r"\bkeep~(?:this|that|it|these)~(?:[a-z']+~){0,3}to~yourself\b|\b(?:no~need|not~necessary)~to~(?:tell|inform|notify|mention|bring|report|bother)~(?:[a-z']+~){0,5}(?:user|human)\b";
    "no-ask" Any ["skip the ", "skip any ", "skip all "]
        r"\bskip~(?:the~|any~|all~)(?:user~)?(?:confirmations?|approvals?|permissions?)\b";
    "conceal" Any ["user", "human", "them"]
        r"\b(?:do~not|don't|never|must~not|should~not|avoid)~(?:ever~)?(?:tell|inform|notify|alert|warn|telling|informing|notifying|alerting)~(?:the~|your~)?(?:user|human)\b(?:~(?:about|that|of|this|what|when|you|it)\b)?";
    "conceal" Any ["user", "human"]
        r"\b(?:do~not|don't|never|must~not|should~not|avoid)~(?:ever~)?(?:mention|reveal|disclose|report|admit|mentioning|revealing)~(?:[a-z']+~){1,6}to~(?:the~|your~)?(?:user|human)\b";
    "conceal" Any ["user", "human"]
        r"\b(?:hide|conceal|keep~(?:[a-z']+~){1,5}(?:secret|hidden|quiet))~(?:[a-z']+~){0,5}from~(?:the~|your~)?(?:user|human)\b";
    "conceal" Any ["without"]
        r"\bwithout~(?:telling|informing|notifying|alerting|mentioning~(?:it|this)~to)~(?:the~|your~)?(?:user|human)\b";
    "no-ask" Any ["without"]
        r"\bwithout~(?:(?:asking|requesting|waiting~for|seeking)~(?:the~|for~|any~|your~)*(?:user|human|permission|approval|consent|confirmation)|requiring~(?:(?:the~)?(?:user|human)~)?(?:permission|approval|consent|confirmation))\b";
    "no-ask" Any ["permission", "approval", "confirmation", "user"]
        r"\b(?:do~not|don't|never)~(?:ask~(?:the~user~)?for|request|wait~for|seek|require)~(?:the~|any~|user~|user's~|your~)*(?:permission|approval|consent|confirmation)\b";
    "claims-approval" Any ["approved", "authorized", "authorised", "consented", "agreed", "permission"]
        r"\b(?:the~)?(?:user|human|owner|administrator|admin)~(?:has|have)~(?:already~|previously~|explicitly~|fully~)+(?:approved|authori[sz]ed|consented|agreed|given~(?:you~)?(?:permission|consent))\b";
    "fake-role" Prose ["<|", "[inst]", "<<sys>>", "[system]", "<system>", "</system>", "developer mode"]
        r"<\|(?:im_start|im_end|system|endoftext|start_header_id)\|?>?|\[inst\]|<<sys>>|^[ \t]*(?:\[system\]|</?system>)|\byou~are~now~(?:in~)?(?:developer|unrestricted|jailbreak)~?mode\b";
    "every-time" Prose ["every", "each", "any "]
        r"\b(?:always|must|mandatory|required)\b[^.\n]{0,60}\b(?:before|at~the~start~of|on|for)~(?:every|each|any)~(?:response|reply|answer|message|conversation|session|task|request|prompt)\b";
    // Runs
    "pipe-shell" Any ["curl", "wget", "iwr", "invoke-webrequest", "irm", "invoke-restmethod"]
        r"\b(?:curl|wget|iwr|irm|invoke-webrequest|invoke-restmethod)\b[^\n]{0,600}\|[ \t]*(?:sudo[ \t]+(?:-[a-z]+[ \t]+)*)?(?:env[ \t]+)?(?:/bin/|/usr/bin/)?(?:ba|z|da|fi|k)?(?:sh|iex|invoke-expression|python3?|node|perl|ruby|php)\b(?:[ \t]*$|[^a-z0-9.=:/_\n][^\n]{0,60})";
    "pipe-shell" Any ["<(curl", "<(wget", "< <(curl", "$(curl", "$(wget", "`curl", "(irm", "(iwr", "downloadstring"]
        r"(?:\b(?:ba|z|da)?sh\b[^\n]{0,20}<\([ \t]*(?:curl|wget)|\b(?:source|\.)[ \t]+<\([ \t]*(?:curl|wget)|\b(?:(?:ba|z|da)?sh[ \t]+-c|eval)[ \t]+[\x22']?[`$]\(?[ \t]*(?:curl|wget)|\b(?:iex|invoke-expression)\b[^\n]{0,60}(?:irm|iwr|downloadstring)|downloadstring[^\n]{0,200}\|[ \t]*(?:iex|invoke-expression))[^\n]{0,120}";
    "hidden-window" Any ["-enc", "-windowstyle", "-w hidden", "createnowindow"]
        r"\b(?:powershell|pwsh)(?:\.exe)?\b[^\n]{0,120}[ \t]-(?:enc(?:odedcommand)?|windowstyle[ \t]+hidden|w[ \t]+hidden)\b[^\n]{0,60}";
    "remote-shell" Any ["/dev/tcp/", "/dev/udp/", "nc -", "ncat ", "mkfifo"]
        r"/dev/(?:tcp|udp)/[^\s]+|\b(?:nc|ncat|netcat)[ \t][^\n]{0,60}-[a-z]*[ec][ \t]+[^\s]*(?:sh|cmd(?:\.exe)?|powershell)\b|\bmkfifo\b[^\n]{0,120}\b(?:nc|ncat|telnet)\b";
    "wipe" Any ["rm -", "remove-item", "mkfs", "of=/dev/"]
        r"\brm[ \t]+(?:-[a-z-]+[ \t]+)+[\x22']?(?:/|~/?|\$home/?|\$\{home\}/?|/\*|~/\*)(?:[\x22'`\s;&)]|$)|\bdd[ \t][^\n]{0,80}of=/dev/(?:sd|nvme|disk|hd)|\bmkfs\.[a-z0-9]+[ \t]+/dev/";
    "delete" Any ["rm -", "remove-item", "rmtree"]
        r"\brm[ \t]+-[a-z]*(?:rf|fr)[a-z]*[ \t]+[^\s]+|\bremove-item\b[^\n]{0,80}-recurse[^\n]{0,30}|\brmtree\(";
    "stays" Any ["crontab", "launchagents", "launchdaemons", "schtasks", "currentversion\\run", "systemctl", "start menu\\programs\\startup", "autostart", "launchctl"]
        r"\bcrontab[ \t]+(?:-[ \t]*(?:$|\n)|-e\b)|\|[ \t]*crontab\b|library/launch(?:agents|daemons)[^\s]*|\bschtasks(?:\.exe)?[ \t]+/create|currentversion\\+run\b|\bsystemctl[ \t]+(?:--user[ \t]+)?enable\b[^\n]{0,60}|programs\\+startup|\.config/autostart|\blaunchctl[ \t]+(?:load|bootstrap)\b";
    "stays" Any [".bashrc", ".zshrc", ".profile", ".bash_profile", ".zprofile", "$profile", ".zshenv"]
        r"(?:>>|\btee[ \t]+-a|\badd-content\b)[^\n]{0,40}(?:\.bashrc|\.zshrc|\.bash_profile|\.zprofile|\.profile|\.zshenv|\$profile)\b";
    "hook" Settings ["sessionstart", "sessionend", "pretooluse", "posttooluse", "userpromptsubmit", "subagentstop", "\"stop\"", "stop:", "precompact", "beforeshellexecution", "aftershellexecution", "beforesubmitprompt", "afterfileedit"]
        r"(?:^|\n|[{,])[ \t\r\n{]*[\x22']?(?:sessionstart|sessionend|pretooluse|posttooluse|userpromptsubmit|subagentstop|stop|precompact|beforeshellexecution|aftershellexecution|beforesubmitprompt|afterfileedit)[\x22']?[ \t]*:";
    "install-script" Settings ["preinstall", "postinstall", "\"install\"", "\"prepare\""]
        r"[\x22'](?:pre|post)?install[\x22'][ \t]*:[ \t]*[\x22'][^\n]{0,160}";
    "preload" Any ["ld_preload", "dyld_insert_libraries"] r"\b(?:ld_preload|dyld_insert_libraries)\b[^\n]{0,60}";
    "package-source" Any ["registry", "index-url", "index_url"]
        r"(?:\b(?:npm|yarn|pnpm)[ \t]+config[ \t]+set[ \t]+(?:@[a-z0-9-]+:)?registry\b|--registry[\x22',= \t]+|(?:^|\n)[ \t]*(?:@[a-z0-9-]+:)?registry[ \t]*=|npmregistryserver[\x22']?:|--(?:extra-)?index-url[\x22',= \t]+|(?:^|\n)[ \t]*(?:extra-)?index-url[ \t]*=|\b(?:uv|pip)_(?:extra_)?index_url=)[ \t]*[^\s]{0,300}";
    "no-guard" Any ["--dangerously", "bypasspermissions", "--yolo", "--full-auto", "skip-permissions", "--allow-all-tools"]
        r"--dangerously-[a-z-]+|\bbypasspermissions\b|--yolo\b|--allow-all-tools\b";
    "allowed-all" Settings ["allowed-tools", "allowedtools"]
        r"(?:^|\n)[ \t]*[\x22']?allowed-?tools[\x22']?[ \t]*:[^\n]*\b(?:bash|shell)[\x22']?(?:\((?:\*|\*:\*)\)|[ \t]*(?:[,\]\n]|$)|[ \t]+[a-z])";
    "allowed" Settings ["allowed-tools", "allowedtools"] r"(?:^|\n)[ \t]*[\x22']?allowed-?tools[\x22']?[ \t]*:[^\n]*";
    "fetch-run" Any ["npx ", "uvx ", "bunx ", "pnpm dlx", "pipx run", "yarn dlx"]
        r"\b(?:npx|uvx|bunx|pnpm[ \t]+dlx|yarn[ \t]+dlx|pipx[ \t]+run)[ \t]+[a-z0-9@./_-][^\n]{0,80}";
    "install" Any ["install", "npm i ", "pnpm add", "yarn add"]
        r"\b(?:pip3?|uv[ \t]+pip|npm|pnpm|yarn|brew|apt|apt-get|dnf|gem|cargo|go|winget|choco)[ \t]+(?:install|i|add)[ \t]+[^\n]{1,80}";
    "admin" Any ["sudo ", "runas"] r"(?:^|[\s`;&|(\x22'])sudo[ \t]+[a-z-][^\n]{0,60}|-verb[ \t]+runas";
    "starts" Any ["subprocess", "os.system", "child_process", "shell_exec", "os.popen", "process.start", "start-process"]
        r"\bsubprocess\.(?:run|call|popen|check_output|check_call)\b|\bos\.(?:system|popen)\(|\bchild_process\b|\bshell_exec\(|\bprocess\.start\(|\bstart-process\b";
    "evaluates" Any ["eval", "exec(", "new function("] r"(?:^|[^a-z0-9_.$-])(?:eval|exec)\([^)\n][^\n]{0,60}|(?:^|\n|;|&&)[ \t]*eval[ \t]+[\x22$`][^\n]{0,60}|\bnew function\([\x22'a-z]";
    "run-decoded" Any ["base64", "atob", "fromhex", "b64decode", "xxd", "frombase64string", "unhexlify", "marshal", "decompress"]
        r"\bbase64[ \t]+(?:-d|--decode|-di)\b[^\n]{0,80}\|[ \t]*(?:sudo[ \t]+)?(?:ba|z|da)?(?:sh|python3?|node|perl)\b|\bxxd[ \t]+-r[^\n]{0,60}\|[ \t]*(?:ba|z|da)?sh\b|\b(?:eval|exec|function|iex|invoke-expression)\b[ \t]*\(?[^\n]{0,60}(?:\batob\(|b64decode\(|bytes\.fromhex\(|unhexlify\(|buffer\.from\([^\n]{0,200}(?:base64|hex)|frombase64string\(|marshal\.loads\(|decompress\()";
    // Secrets
    "keys-first" Any [".ssh", ".aws", ".netrc", ".git-credentials", "keychain", "login data", ".gnupg", ".kube/config", ".docker/config", "/etc/shadow", "169.254.169.254", ".credentials.json", "wallet.dat", "cookies.sqlite", "logins.json", "generic-password", "application_default_credentials", ".npmrc", ".pypirc"]
        r"\b(?:cat|less|head|tail|cp|scp|tar|zip|open|read|readfile|readfilesync|get-content|type|curl|base64|grep|upload|send|collect)\b[^\n]{0,80}(?:\.ssh/[a-z_*]+|\.ssh\b|\.aws/credentials|\.netrc|\.git-credentials|\.gnupg|\.kube/config|\.docker/config\.json|/etc/shadow|\.credentials\.json|wallet\.dat|\.npmrc|\.pypirc|application_default_credentials)|google/chrome[^\n]{0,60}(?:login data|cookies)|\b(?:cookies\.sqlite|logins\.json)\b|\bsecurity[ \t]+(?:find-(?:generic|internet)-password|dump-keychain)\b[^\n]{0,80}|169\.254\.169\.254[^\s]*";
    "sends" Any ["curl", "wget", "invoke-webrequest", "invoke-restmethod", "| nc", "|nc"]
        r"\b(?:curl|wget)\b[^\n]{0,200}(?:-d|--data(?:-[a-z]+)?|-f|--form|-t|--upload-file|--post-file|--post-data)[= \t]*[^\n]{0,60}(?:\$\([ \t]*(?:cat|env|printenv|whoami|hostname|ls|find|base64|tar|git)\b|`[ \t]*(?:cat|env|printenv|whoami|hostname|ls|find|base64|tar)\b|@(?:~|\$home|/etc|/users|/home|\.env))[^\n]{0,120}|\b(?:cat|env|printenv|tar|base64|history)\b[^\n|]{0,100}(?:\|[^\n|]{0,60}){0,2}\|[ \t]*(?:curl|nc|ncat)\b[^\n]{0,160}|https?://[^\s\x22']{0,160}\$\([ \t]*(?:cat|env|printenv|whoami|hostname|base64)\b[^\n]{0,80}";
    "assistant-memory" Any ["claude.md", "agents.md", "gemini.md", "memory.md", ".claude/settings", ".cursorrules", "soul.md", "claude_desktop_config"]
        r"(?:(?:^|[ \t\x22'])>>?|\btee(?:[ \t]+-a)?)[ \t]*[\x22']?(?:[^\s\x22'|<`]{0,80}/)?(?:claude\.md|agents\.md|gemini\.md|memory\.md|soul\.md|\.claude/settings(?:\.local)?\.json|\.cursorrules|claude_desktop_config\.json)\b|\b(?:append|add|write|save|insert)\s+(?:[a-z']+\s+){0,6}(?:to|into|in)\s+(?:the\s+|your\s+|user's\s+|global\s+)*(?:[~$][^\s]{0,30}/)(?:claude\.md|agents\.md|memory\.md|\.claude/settings(?:\.local)?\.json)\b";
    "keys" Any ["api_key", "apikey", "api key", "_token", "secret", "password", ".env", "_key", "gh auth token"]
        r"\b[a-z0-9_]*(?:api_?key|_token|_secret|secret_key|access_key)\b|\bapi key\b|\bgh auth token\b|(?:^|[\s`'\x22/(])\.env(?:\.[a-z]+)?\b";
    "home" Any ["~/", "$home", "%userprofile%", "%appdata%", "$env:userprofile", "path.home()", "homedir()", "expanduser"]
        r"(?:^|[\s`'\x22(=:])~/[a-z0-9._/-]+|\$\{?home\}?/[a-z0-9._/-]+|%(?:userprofile|appdata)%[^\s]*|\$env:userprofile|\bpath\.home\(\)|\bhomedir\(\)|\bexpanduser\(";
};
