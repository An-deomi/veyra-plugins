import QtQuick
import QtQuick.Layouts
import Quickshell
import Quickshell.Io
import "RenFrames.js" as RenFrames

// Native Veyra v2 Desktop Widget: Pixel Ren (Live Antigravity Zero-G Companion).
// Pure QtQuick + QtQuick.Layouts + Quickshell.Io; zero qs.Core imports, zero
// Qt5Compat.GraphicalEffects, zero aggressive polling (event-driven FileView).
Item {
    id: root

    property var pluginApi: null

    readonly property string stateFilePath: {
        const rt = Quickshell.env("XDG_RUNTIME_DIR");
        if (rt && rt.length > 0)
            return rt + "/veyra-ren-pet.json";
        const stateHome = Quickshell.env("XDG_STATE_HOME") || ((Quickshell.env("HOME") || "") + "/.local/state");
        return stateHome + "/veyra/veyra-ren-pet.json";
    }

    readonly property var tokens: pluginApi ? pluginApi.tokens : null
    readonly property var colors: pluginApi ? pluginApi.colors : null
    readonly property var eco: pluginApi ? pluginApi.eco : null
    readonly property string pluginDir: (pluginApi && pluginApi.pluginDir) ? String(pluginApi.pluginDir) : ""
    readonly property bool editMode: Boolean(pluginApi && pluginApi.editMode)
    readonly property bool ecoMax: Boolean(eco && (eco.isMax || eco.ecoMax))
    readonly property bool desktopCovered: Boolean(eco && eco.desktopCovered)
    readonly property var widgetData: (pluginApi && pluginApi.widgetData && typeof pluginApi.widgetData === "object")
        ? pluginApi.widgetData
        : ({})

    // Persisted widget preferences
    readonly property string paletteMode: String(widgetData.paletteMode || "zerog") === "matugen" ? "matugen" : "zerog"
    readonly property bool useMatugen: paletteMode === "matugen"
    readonly property int spriteScale: {
        const s = Math.round(Number(widgetData.spriteScale));
        if (s === 1 || s === 2 || s === 3)
            return s;
        return 2;
    }
    readonly property real widgetOpacity: {
        const v = Number(widgetData.widgetOpacity);
        if (!Number.isFinite(v))
            return 1.0;
        return Math.max(0.25, Math.min(1.0, v));
    }
    readonly property bool shadesAlwaysOn: Boolean(widgetData.shadesAlwaysOn)

    // Antigravity Zero-G locked palette vs live Matugen tokens
    readonly property color colBg: useMatugen
        ? (tokens ? tokens.surface0 : (colors ? colors.opaqueBg : "#141521"))
        : "#141521"
    readonly property color colSurface: useMatugen
        ? (tokens ? tokens.surface1 : (colors ? colors.bgSecondary : "#1B1D2E"))
        : "#1B1D2E"
    readonly property color colSurfaceAlt: useMatugen
        ? (tokens ? tokens.surface2 : (colors ? colors.bgTertiary : "#24273D"))
        : "#24273D"
    readonly property color colText: useMatugen
        ? (tokens ? tokens.textPrimary : (colors ? colors.fg : "#F4EDE4"))
        : "#F4EDE4"
    readonly property color colMuted: useMatugen
        ? (tokens ? tokens.textMuted : (colors ? colors.muted : "#9DA3C2"))
        : "#9DA3C2"
    readonly property color colAccent: useMatugen
        ? (tokens ? tokens.accent : (colors ? colors.accent : "#4F8CFF"))
        : "#4F8CFF"
    readonly property color colCyan: useMatugen
        ? (tokens ? tokens.accentComplementary : (colors ? colors.accentComplementary : "#38BDF8"))
        : "#38BDF8"
    readonly property color colViolet: useMatugen
        ? (tokens ? tokens.accentComplementary : "#A78BFA")
        : "#A78BFA"
    readonly property color colOutline: useMatugen
        ? (tokens ? tokens.outlineContrast : "#0D0E17")
        : "#0D0E17"
    readonly property color colOutlineStrong: useMatugen
        ? (tokens ? tokens.outlineStrong : "#384166")
        : "#384166"
    readonly property color colShadow: useMatugen
        ? (tokens ? tokens.hardShadowColor : "#B8000000")
        : "#C40D0E17"
    readonly property string fontDisplay: tokens ? tokens.displayFontFamily : "monospace"

    // Live agent hook state
    property string hookStatus: "idle"
    property int subagentCount: 0
    property double lastEventMs: Date.now()
    property bool isSleeping: false
    property string overrideState: ""
    property bool stateFileMissing: false

    // Animation & UI state
    property int animFrame: 0
    property int bobStep: 0
    property real orbitAngle: 0.0
    property bool settingsOpen: false
    property bool _hadInitialLoad: false

    readonly property bool animPaused: !root.visible || root.desktopCovered || root.ecoMax

    readonly property string displayState: {
        if (root.overrideState !== "")
            return root.overrideState;
        if (root.hookStatus === "celebrate")
            return "celebrate";
        if (root.hookStatus === "error")
            return "error";
        if (root.isSleeping)
            return "sleep";
        if (root.subagentCount > 0 && (root.hookStatus === "idle" || root.hookStatus === "thinking"))
            return "supervising";
        return root.hookStatus;
    }

    readonly property int stateRow: {
        const r = RenFrames.STATE_ROWS[root.displayState];
        return r !== undefined ? r : 0;
    }

    readonly property bool showShadesOverlay: root.shadesAlwaysOn
        && root.displayState !== "sleep"
        && root.displayState !== "celebrate"

    readonly property int frameIntervalMs: {
        switch (root.displayState) {
        case "sleep":
            return 900;
        case "idle":
        case "error":
            return 700;
        case "terminal":
        case "editing":
            return 260;
        case "celebrate":
        case "wave":
            return 210;
        default:
            return 420;
        }
    }

    readonly property int bobOffsetY: {
        if (root.animPaused || root.displayState === "sleep")
            return 0;
        if (root.displayState === "celebrate") {
            const hops = [0, -6, 0, -5];
            return hops[root.animFrame % 4];
        }
        const wave = [0, -2, -3, -2];
        return wave[root.bobStep % 4];
    }

    readonly property int spritePxW: RenFrames.FRAME_W * root.spriteScale
    readonly property int spritePxH: RenFrames.FRAME_H * root.spriteScale
    readonly property real orbitRx: Math.min(88, Math.max(46, root.spritePxW * 0.56 + 16))
    readonly property real orbitRy: Math.min(48, Math.max(24, root.spritePxH * 0.25 + 10))
    readonly property int starPx: root.spriteScale === 1 ? 16 : (root.spriteScale === 2 ? 22 : 26)
    readonly property bool showSubagents: root.subagentCount > 0 && root.displayState !== "sleep"

    readonly property string statusBadgeText: {
        if (root.displayState === "sleep")
            return "REN · ZZZ";
        if (root.displayState === "wave")
            return "REN · HEY";
        if (root.displayState === "idle_coffee")
            return "REN · COFFEE";
        if (root.displayState === "celebrate")
            return "REN · DONE";
        if (root.displayState === "error")
            return "REN · ???";
        if (root.showSubagents && root.displayState === "supervising")
            return "REN · " + root.subagentCount + (root.subagentCount === 1 ? " AGENT" : " AGENTS");
        switch (root.displayState) {
        case "terminal": return "REN · TERM";
        case "editing": return "REN · EDIT";
        case "reading": return "REN · READ";
        case "browsing": return "REN · WEB";
        case "thinking": return "REN · THINK";
        default: return "REN · CHILL";
        }
    }

    readonly property string sheetUrl: root.pluginDir !== ""
        ? ("file://" + root.pluginDir + "/sprites/ren_sheet.png")
        : "sprites/ren_sheet.png"
    readonly property string shadesUrl: root.pluginDir !== ""
        ? ("file://" + root.pluginDir + "/sprites/shades_overlay.png")
        : "sprites/shades_overlay.png"
    readonly property string starUrl: root.pluginDir !== ""
        ? ("file://" + root.pluginDir + "/sprites/star_subagent.png")
        : "sprites/star_subagent.png"

    readonly property var matugenPalette: {
        const acc = root.colAccent;
        const comp = root.colCyan;
        const txt = root.colText;
        const bg = root.colBg;
        const ink = root.colOutline;
        return {
            "o": ink.toString(),
            "d": Qt.darker(acc, 1.55).toString(),
            "b": acc.toString(),
            "l": Qt.lighter(acc, 1.28).toString(),
            "h": Qt.lighter(txt, 1.05).toString(),
            "v": Qt.darker(comp, 1.20).toString(),
            "a": comp.toString(),
            "k": bg.toString(),
            "w": txt.toString(),
            "c": comp.toString(),
            "i": Qt.lighter(comp, 1.45).toString(),
            "p": "#E59CE8",
            "g": "#4ADE80",
            "r": "#F87171",
            "y": "#FDE047",
            "s": Qt.lighter(root.colSurface, 2.2).toString(),
            "m": Qt.lighter(root.colSurface, 1.45).toString(),
            "f": "#6F4E37"
        };
    }

    implicitWidth: 216
    implicitHeight: 224

    function persistData(patch) {
        if (pluginApi && typeof pluginApi.updateWidgetData === "function")
            pluginApi.updateWidgetData(patch);
    }

    function playSound(kind) {
        if (pluginApi && typeof pluginApi.playUiSound === "function")
            pluginApi.playUiSound(kind);
    }

    function sanitizeStatus(raw) {
        const s = String(raw || "idle").trim().toLowerCase();
        const allowed = {
            "idle": true,
            "thinking": true,
            "terminal": true,
            "editing": true,
            "reading": true,
            "browsing": true,
            "supervising": true,
            "celebrate": true,
            "error": true,
            "sleep": true
        };
        return allowed[s] ? s : "idle";
    }

    function scheduleSleepFrom(timestampMs) {
        const elapsed = Math.max(0, Date.now() - timestampMs);
        const remaining = 300000 - elapsed;
        if (remaining <= 0) {
            sleepTimer.stop();
            root.isSleeping = true;
        } else {
            root.isSleeping = false;
            sleepTimer.interval = Math.max(100, Math.round(remaining));
            sleepTimer.restart();
        }
    }

    function applyStateJson(rawText) {
        const trimmed = String(rawText || "").trim();
        if (trimmed === "")
            return;
        let data = null;
        try {
            data = JSON.parse(trimmed);
        } catch (err) {
            return;
        }
        if (!data || typeof data !== "object")
            return;

        const incomingStatus = root.sanitizeStatus(data.status);
        const rawCount = Number(data.subagent_count);
        const nextCount = Number.isFinite(rawCount)
            ? Math.max(0, Math.min(5, Math.round(rawCount)))
            : 0;
        const rawTs = Number(data.timestamp);
        const eventMs = (Number.isFinite(rawTs) && rawTs > 0)
            ? (rawTs > 100000000000 ? rawTs : rawTs * 1000)
            : Date.now();
        const elapsedMs = Math.max(0, Date.now() - eventMs);

        root.stateFileMissing = false;
        root.lastEventMs = eventMs;
        root.subagentCount = nextCount;

        celebrateTimer.stop();
        errorTimer.stop();

        if (incomingStatus === "celebrate") {
            if (elapsedMs < 3000) {
                root.overrideState = "";
                root.isSleeping = false;
                root.hookStatus = "celebrate";
                root.animFrame = 0;
                celebrateTimer.interval = Math.max(100, Math.round(3000 - elapsedMs));
                celebrateTimer.restart();
                root.scheduleSleepFrom(eventMs);
            } else {
                root.hookStatus = "idle";
                root.scheduleSleepFrom(eventMs);
            }
        } else if (incomingStatus === "error") {
            if (elapsedMs < 8000) {
                root.overrideState = "";
                root.isSleeping = false;
                root.hookStatus = "error";
                errorTimer.interval = Math.max(100, Math.round(8000 - elapsedMs));
                errorTimer.restart();
                root.scheduleSleepFrom(eventMs);
            } else {
                root.hookStatus = "idle";
                root.scheduleSleepFrom(eventMs);
            }
        } else if (incomingStatus === "sleep") {
            root.overrideState = "";
            root.hookStatus = "idle";
            root.isSleeping = true;
            sleepTimer.stop();
        } else {
            root.overrideState = "";
            root.hookStatus = incomingStatus;
            root.scheduleSleepFrom(eventMs);
        }

        if (!root._hadInitialLoad) {
            root._hadInitialLoad = true;
            root.animFrame = 0;
        }
        root.repaintMatugenIfNeeded();
    }

    function repaintMatugenIfNeeded() {
        if (!root.useMatugen)
            return;
        if (matugenCanvas.available)
            matugenCanvas.requestPaint();
    }

    function handleLeftClick() {
        if (root.editMode)
            return;
        if (root.settingsOpen) {
            root.settingsOpen = false;
            return;
        }
        root.playSound("ui-tick");
        root.animFrame = 0;
        if (root.isSleeping) {
            root.isSleeping = false;
            root.hookStatus = "idle";
            root.overrideState = "idle_coffee";
            overrideEndTimer.interval = 4500;
            overrideEndTimer.restart();
        } else {
            root.overrideState = "wave";
            overrideEndTimer.interval = 2200;
            overrideEndTimer.restart();
        }
        root.lastEventMs = Date.now();
        sleepTimer.interval = 300000;
        sleepTimer.restart();
        root.repaintMatugenIfNeeded();
    }

    onDisplayStateChanged: {
        root.animFrame = 0;
        root.repaintMatugenIfNeeded();
    }
    onUseMatugenChanged: root.repaintMatugenIfNeeded()
    onShowShadesOverlayChanged: root.repaintMatugenIfNeeded()
    onColAccentChanged: root.repaintMatugenIfNeeded()
    onColCyanChanged: root.repaintMatugenIfNeeded()
    onColTextChanged: root.repaintMatugenIfNeeded()
    onColBgChanged: root.repaintMatugenIfNeeded()
    onEditModeChanged: {
        if (root.editMode)
            root.settingsOpen = false;
    }
    onDesktopCoveredChanged: {
        if (!root.desktopCovered) {
            stateFile.reload();
            if (root.hookStatus !== "celebrate" && root.hookStatus !== "error")
                root.scheduleSleepFrom(root.lastEventMs);
        }
    }

    Component.onCompleted: {
        root.scheduleSleepFrom(root.lastEventMs);
    }

    // Event-driven watcher on $XDG_RUNTIME_DIR/veyra-ren-pet.json (zero idle polling when present)
    FileView {
        id: stateFile

        path: root.stateFilePath
        watchChanges: !root.desktopCovered
        printErrors: false
        onLoaded: {
            root.stateFileMissing = false;
            root.applyStateJson(text());
        }
        onLoadFailed: {
            root.stateFileMissing = true;
        }
        onFileChanged: reload()
    }

    // Low-frequency fallback ONLY while state file has not yet been created
    Timer {
        id: missingFileRetryTimer

        interval: 15000
        repeat: true
        running: root.stateFileMissing && !root.desktopCovered && !root.ecoMax
        onTriggered: stateFile.reload()
    }

    // Frame cadence timer (paused when hidden / covered / ecoMax)
    Timer {
        id: frameTimer

        interval: root.frameIntervalMs
        repeat: true
        running: !root.animPaused
        onTriggered: {
            root.animFrame = (root.animFrame + 1) % 4;
            root.repaintMatugenIfNeeded();
        }
    }

    // Slow stepped zero-G floating bob
    Timer {
        id: bobTimer

        interval: 420
        repeat: true
        running: !root.animPaused && root.displayState !== "sleep" && root.displayState !== "celebrate"
        onTriggered: root.bobStep = (root.bobStep + 1) % 4
    }

    // Smooth subagent star orbit (active ONLY when subagents > 0 and awake)
    Timer {
        id: orbitTimer

        interval: 120
        repeat: true
        running: !root.animPaused && root.showSubagents
        onTriggered: {
            root.orbitAngle = (root.orbitAngle + 0.08) % (Math.PI * 2);
        }
    }

    // ~40s calm idle coffee quirk
    Timer {
        id: coffeeQuirkTimer

        interval: 40000
        repeat: true
        running: !root.animPaused && root.displayState === "idle" && !root.isSleeping && !root.settingsOpen
        onTriggered: {
            root.overrideState = "idle_coffee";
            root.animFrame = 0;
            overrideEndTimer.interval = 4800;
            overrideEndTimer.restart();
        }
    }

    // One-shot return timers
    Timer {
        id: overrideEndTimer

        repeat: false
        onTriggered: {
            root.overrideState = "";
            root.animFrame = 0;
            root.repaintMatugenIfNeeded();
        }
    }

    Timer {
        id: celebrateTimer

        interval: 3000
        repeat: false
        onTriggered: {
            root.hookStatus = "idle";
            root.animFrame = 0;
            root.repaintMatugenIfNeeded();
        }
    }

    Timer {
        id: errorTimer

        interval: 8000
        repeat: false
        onTriggered: {
            if (root.hookStatus === "error") {
                root.hookStatus = "idle";
                root.animFrame = 0;
                root.repaintMatugenIfNeeded();
            }
        }
    }

    Timer {
        id: sleepTimer

        interval: 300000
        repeat: false
        onTriggered: {
            if (root.hookStatus === "idle" && root.overrideState === "") {
                root.isSleeping = true;
                root.animFrame = 0;
                root.repaintMatugenIfNeeded();
            }
        }
    }

    HoverHandler {
        id: widgetHover
    }

    Item {
        id: contentRoot

        anchors.fill: parent
        opacity: root.widgetOpacity

        // Stage centered inside widget bounds
        Item {
            id: stage

            width: root.width
            height: 192
            x: 0
            y: 4

            // Subtle dotted cyan orbit ring behind Ren when supervising subagents
            Repeater {
                model: root.showSubagents ? 20 : 0

                delegate: Rectangle {
                    required property int index
                    readonly property real theta: (index / 20.0) * Math.PI * 2
                    width: 2
                    height: 2
                    x: Math.round(stage.width / 2 + Math.cos(theta) * root.orbitRx - 1)
                    y: Math.round(stage.height / 2 + 4 + Math.sin(theta) * root.orbitRy - 1)
                    color: root.colCyan
                    opacity: Math.sin(theta) < 0 ? 0.35 : 0.65
                    z: Math.sin(theta) < 0 ? 1 : 6
                }
            }

            // Orbiting mini-sparkle subagent stars (up to 5)
            Repeater {
                model: root.showSubagents ? root.subagentCount : 0

                delegate: Item {
                    id: starWrap

                    required property int index
                    readonly property real theta: root.orbitAngle + (index * Math.PI * 2) / Math.max(1, root.subagentCount)
                    readonly property bool inBack: Math.sin(theta) < 0
                    readonly property int starFrame: (root.animFrame + index) % 2

                    width: root.starPx
                    height: root.starPx
                    x: Math.round(stage.width / 2 + Math.cos(theta) * root.orbitRx - width / 2)
                    y: Math.round(stage.height / 2 + 4 + Math.sin(theta) * root.orbitRy - height / 2)
                    z: inBack ? 2 : 8
                    opacity: inBack ? 0.85 : 1.0

                    // Zero-G crisp PNG star
                    Item {
                        anchors.fill: parent
                        clip: true
                        visible: !root.useMatugen

                        Image {
                            source: root.starUrl
                            width: parent.width * 2
                            height: parent.height
                            x: -starWrap.starFrame * parent.width
                            y: 0
                            smooth: false
                            mipmap: false
                            cache: true
                        }
                    }

                    // Matugen Sync Canvas star
                    Canvas {
                        id: starCanvas

                        anchors.fill: parent
                        visible: root.useMatugen
                        smooth: false
                        onAvailableChanged: if (available && visible) requestPaint()
                        onVisibleChanged: if (available && visible) requestPaint()

                        Connections {
                            target: root
                            function onAnimFrameChanged() {
                                if (starCanvas.visible && starCanvas.available)
                                    starCanvas.requestPaint();
                            }
                            function onColAccentChanged() {
                                if (starCanvas.visible && starCanvas.available)
                                    starCanvas.requestPaint();
                            }
                            function onColCyanChanged() {
                                if (starCanvas.visible && starCanvas.available)
                                    starCanvas.requestPaint();
                            }
                        }

                        onPaint: {
                            const ctx = getContext("2d");
                            ctx.save();
                            ctx.setTransform(1, 0, 0, 1, 0, 0);
                            ctx.clearRect(0, 0, width, height);
                            ctx.scale(width / RenFrames.STAR_SIZE, height / RenFrames.STAR_SIZE);
                            RenFrames.drawRle(ctx, RenFrames.STARS[starWrap.starFrame], RenFrames.STAR_SIZE, root.matugenPalette);
                            ctx.restore();
                        }
                    }
                }
            }

            // Ren sprite container centered with integer pixel bob
            Item {
                id: spriteBox

                width: root.spritePxW
                height: root.spritePxH
                x: Math.round((stage.width - width) / 2)
                y: Math.round((stage.height - height) / 2) + root.bobOffsetY
                z: 5

                // Zero-G mode: native crisp PNG sprite sheet (zero Canvas cost)
                Item {
                    anchors.fill: parent
                    clip: true
                    visible: !root.useMatugen

                    Image {
                        source: root.sheetUrl
                        width: RenFrames.FRAME_W * 4 * root.spriteScale
                        height: RenFrames.FRAME_H * 12 * root.spriteScale
                        x: -(root.animFrame % 4) * RenFrames.FRAME_W * root.spriteScale
                        y: -root.stateRow * RenFrames.FRAME_H * root.spriteScale
                        smooth: false
                        mipmap: false
                        cache: true
                    }

                    Image {
                        visible: root.showShadesOverlay
                        source: root.shadesUrl
                        width: RenFrames.FRAME_W * root.spriteScale
                        height: RenFrames.FRAME_H * root.spriteScale
                        x: 0
                        y: (root.displayState === "celebrate" && (root.animFrame === 1 || root.animFrame === 3))
                            ? -2 * root.spriteScale
                            : 0
                        smooth: false
                        mipmap: false
                        cache: true
                    }
                }

                // Matugen Sync mode: live token-recolored pixel Canvas
                Canvas {
                    id: matugenCanvas

                    anchors.fill: parent
                    visible: root.useMatugen
                    smooth: false
                    onAvailableChanged: if (available && visible) requestPaint()
                    onVisibleChanged: if (available && visible) requestPaint()
                    onWidthChanged: if (available && visible) requestPaint()

                    onPaint: {
                        const ctx = getContext("2d");
                        ctx.save();
                        ctx.setTransform(1, 0, 0, 1, 0, 0);
                        ctx.clearRect(0, 0, width, height);
                        ctx.scale(root.spriteScale, root.spriteScale);
                        const list = RenFrames.FRAMES[root.displayState] || RenFrames.FRAMES.idle;
                        const rle = list[root.animFrame % list.length];
                        const pal = root.matugenPalette;
                        RenFrames.drawRle(ctx, rle, RenFrames.FRAME_W, pal);
                        if (root.showShadesOverlay)
                            RenFrames.drawRle(ctx, RenFrames.SHADES, RenFrames.FRAME_W, pal);
                        ctx.restore();
                    }
                }
            }

            // Click handler (active only outside Edit Mode & popover closed)
            MouseArea {
                anchors.fill: parent
                enabled: !root.editMode
                acceptedButtons: Qt.LeftButton | Qt.RightButton
                cursorShape: root.settingsOpen ? Qt.ArrowCursor : Qt.PointingHandCursor
                z: 10
                onClicked: (mouse) => {
                    if (mouse.button === Qt.RightButton) {
                        root.playSound("ui-tick");
                        root.settingsOpen = !root.settingsOpen;
                    } else {
                        root.handleLeftClick();
                    }
                }
            }
        }

        // Hover-only Neo-Cartoon status chip strictly inside 216x224 bounds
        Item {
            anchors.horizontalCenter: parent.horizontalCenter
            anchors.bottom: parent.bottom
            anchors.bottomMargin: 4
            implicitWidth: statusLbl.implicitWidth + 14
            implicitHeight: 20
            visible: (widgetHover.hovered || root.displayState === "error" || root.settingsOpen) && !root.editMode
            z: 12

            Rectangle {
                x: 2
                y: 2
                width: parent.width
                height: parent.height - 2
                radius: 4
                color: root.colShadow
            }

            Rectangle {
                x: 0
                y: 0
                width: parent.width
                height: parent.height - 2
                radius: 4
                color: root.colSurface
                border.width: 2
                border.color: root.displayState === "error" ? root.colCyan : root.colOutline

                Text {
                    id: statusLbl

                    anchors.centerIn: parent
                    text: root.statusBadgeText
                    font.family: root.fontDisplay
                    font.pixelSize: 8
                    font.bold: true
                    font.letterSpacing: 0.6
                    color: root.colText
                }
            }
        }
    }

    // Compact Neo-Cartoon settings popover — strictly inside 216x224 Wayland mask bounds!
    Item {
        id: settingsPopover

        visible: root.settingsOpen && !root.editMode
        x: 6
        y: 8
        width: 204
        height: 208
        z: 50

        // Absorb clicks so they don't pass through to Ren underneath
        MouseArea {
            anchors.fill: parent
            acceptedButtons: Qt.LeftButton | Qt.RightButton
            onClicked: (mouse) => {
                if (mouse.button === Qt.RightButton)
                    root.settingsOpen = false;
            }
        }

        // Hard-offset pixel shadow
        Rectangle {
            x: 4
            y: 4
            width: parent.width - 4
            height: parent.height - 4
            radius: 6
            color: root.colShadow
        }

        Rectangle {
            x: 0
            y: 0
            width: parent.width - 4
            height: parent.height - 4
            radius: 6
            color: root.colBg
            border.width: 2
            border.color: root.colOutlineStrong

            ColumnLayout {
                anchors.fill: parent
                anchors.margins: 9
                spacing: 6

                // Header
                RowLayout {
                    Layout.fillWidth: true

                    Rectangle {
                        Layout.preferredWidth: 6
                        Layout.preferredHeight: 6
                        color: root.colCyan
                        Layout.alignment: Qt.AlignVCenter
                    }

                    Text {
                        text: "REN SETTINGS"
                        font.family: root.fontDisplay
                        font.pixelSize: 9
                        font.bold: true
                        color: root.colText
                        Layout.alignment: Qt.AlignVCenter
                    }

                    Item { Layout.fillWidth: true }

                    Rectangle {
                        Layout.preferredWidth: 18
                        Layout.preferredHeight: 18
                        radius: 3
                        color: closeMouse.containsMouse ? root.colSurfaceAlt : root.colSurface
                        border.width: 1
                        border.color: root.colOutlineStrong

                        Text {
                            anchors.centerIn: parent
                            text: "×"
                            font.family: root.fontDisplay
                            font.pixelSize: 11
                            font.bold: true
                            color: root.colText
                        }

                        MouseArea {
                            id: closeMouse

                            anchors.fill: parent
                            hoverEnabled: true
                            cursorShape: Qt.PointingHandCursor
                            onClicked: {
                                root.playSound("ui-tick");
                                root.settingsOpen = false;
                            }
                        }
                    }
                }

                // Palette Mode
                ColumnLayout {
                    Layout.fillWidth: true
                    spacing: 3

                    Text {
                        text: "PALETTE MODE"
                        font.family: root.fontDisplay
                        font.pixelSize: 7
                        font.bold: true
                        color: root.colMuted
                    }

                    RowLayout {
                        Layout.fillWidth: true
                        spacing: 4

                        Repeater {
                            model: [
                                { "label": "ZERO-G", "value": "zerog" },
                                { "label": "MATUGEN", "value": "matugen" }
                            ]

                            delegate: Rectangle {
                                required property var modelData
                                readonly property bool active: root.paletteMode === modelData.value

                                Layout.fillWidth: true
                                implicitHeight: 22
                                radius: 3
                                color: active ? root.colAccent : root.colSurface
                                border.width: 2
                                border.color: active ? root.colOutline : root.colOutlineStrong

                                Text {
                                    anchors.centerIn: parent
                                    text: parent.modelData.label
                                    font.family: root.fontDisplay
                                    font.pixelSize: 8
                                    font.bold: true
                                    color: parent.active ? "#0D0E17" : root.colText
                                }

                                MouseArea {
                                    anchors.fill: parent
                                    cursorShape: Qt.PointingHandCursor
                                    onClicked: {
                                        root.playSound("ui-tick");
                                        root.persistData({ "paletteMode": parent.modelData.value });
                                    }
                                }
                            }
                        }
                    }
                }

                // Scale (1x / 2x / 3x)
                ColumnLayout {
                    Layout.fillWidth: true
                    spacing: 3

                    Text {
                        text: "SCALE"
                        font.family: root.fontDisplay
                        font.pixelSize: 7
                        font.bold: true
                        color: root.colMuted
                    }

                    RowLayout {
                        Layout.fillWidth: true
                        spacing: 4

                        Repeater {
                            model: [1, 2, 3]

                            delegate: Rectangle {
                                required property int modelData
                                readonly property bool active: root.spriteScale === modelData

                                Layout.fillWidth: true
                                implicitHeight: 22
                                radius: 3
                                color: active ? root.colCyan : root.colSurface
                                border.width: 2
                                border.color: active ? root.colOutline : root.colOutlineStrong

                                Text {
                                    anchors.centerIn: parent
                                    text: parent.modelData + "x"
                                    font.family: root.fontDisplay
                                    font.pixelSize: 8
                                    font.bold: true
                                    color: parent.active ? "#0D0E17" : root.colText
                                }

                                MouseArea {
                                    anchors.fill: parent
                                    cursorShape: Qt.PointingHandCursor
                                    onClicked: {
                                        root.playSound("ui-tick");
                                        root.persistData({ "spriteScale": parent.modelData });
                                    }
                                }
                            }
                        }
                    }
                }

                // Opacity
                ColumnLayout {
                    Layout.fillWidth: true
                    spacing: 3

                    Text {
                        text: "OPACITY"
                        font.family: root.fontDisplay
                        font.pixelSize: 7
                        font.bold: true
                        color: root.colMuted
                    }

                    RowLayout {
                        Layout.fillWidth: true
                        spacing: 3

                        Repeater {
                            model: [
                                { "label": "100%", "value": 1.0 },
                                { "label": "85%", "value": 0.85 },
                                { "label": "70%", "value": 0.70 },
                                { "label": "50%", "value": 0.50 }
                            ]

                            delegate: Rectangle {
                                required property var modelData
                                readonly property bool active: Math.abs(root.widgetOpacity - modelData.value) < 0.03

                                Layout.fillWidth: true
                                implicitHeight: 21
                                radius: 3
                                color: active ? root.colViolet : root.colSurface
                                border.width: 2
                                border.color: active ? root.colOutline : root.colOutlineStrong

                                Text {
                                    anchors.centerIn: parent
                                    text: parent.modelData.label
                                    font.family: root.fontDisplay
                                    font.pixelSize: 7
                                    font.bold: true
                                    color: parent.active ? "#0D0E17" : root.colText
                                }

                                MouseArea {
                                    anchors.fill: parent
                                    cursorShape: Qt.PointingHandCursor
                                    onClicked: {
                                        root.playSound("ui-tick");
                                        root.persistData({ "widgetOpacity": parent.modelData.value });
                                    }
                                }
                            }
                        }
                    }
                }

                // Shades Always On toggle
                Rectangle {
                    Layout.fillWidth: true
                    implicitHeight: 24
                    radius: 3
                    color: root.shadesAlwaysOn ? root.colSurfaceAlt : root.colSurface
                    border.width: 2
                    border.color: root.shadesAlwaysOn ? root.colCyan : root.colOutlineStrong

                    RowLayout {
                        anchors.fill: parent
                        anchors.leftMargin: 7
                        anchors.rightMargin: 7

                        Text {
                            text: "SHADES ALWAYS ON"
                            font.family: root.fontDisplay
                            font.pixelSize: 7
                            font.bold: true
                            color: root.colText
                            Layout.fillWidth: true
                        }

                        Text {
                            text: root.shadesAlwaysOn ? "ON" : "OFF"
                            font.family: root.fontDisplay
                            font.pixelSize: 7
                            font.bold: true
                            color: root.shadesAlwaysOn ? root.colCyan : root.colMuted
                        }
                    }

                    MouseArea {
                        anchors.fill: parent
                        cursorShape: Qt.PointingHandCursor
                        onClicked: {
                            root.playSound("ui-tick");
                            root.persistData({ "shadesAlwaysOn": !root.shadesAlwaysOn });
                        }
                    }
                }
            }
        }
    }
}
