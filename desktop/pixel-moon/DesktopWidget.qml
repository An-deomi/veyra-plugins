import QtQuick
import QtQuick.Layouts
import "PixelMoonEngine.js" as Engine

// Pixel Moon — Veyra v2 Desktop Widget Plugin
// Procedural pixel-art rooftop night-sky diorama with real astronomical moon phases.
// Pure QtQuick + QtQuick.Layouts + Canvas (RLE fillRect), zero qs.Core, zero Qt5Compat.
Item {
    id: root

    property var pluginApi: null

    readonly property var tokens: pluginApi ? pluginApi.tokens : null
    readonly property var colors: pluginApi ? pluginApi.colors : null
    readonly property var theme: pluginApi ? pluginApi.theme : null
    readonly property var eco: pluginApi ? pluginApi.eco : null
    readonly property bool editMode: Boolean(pluginApi && pluginApi.editMode)
    readonly property bool ecoMax: Boolean(eco && eco.isMax)
    readonly property bool desktopCovered: Boolean(eco && eco.desktopCovered)
    readonly property var widgetData: (pluginApi && pluginApi.widgetData && typeof pluginApi.widgetData === "object")
        ? pluginApi.widgetData
        : ({})

    // Live Matugen / Veyra palette with safe pre-injection defaults
    readonly property color colSurface0: tokens ? tokens.surface0 : (colors ? colors.opaqueBg : "#111018")
    readonly property color colSurface1: tokens ? tokens.surface1 : (colors ? colors.bgSecondary : "#1b1826")
    readonly property color colSurface2: tokens ? tokens.surface2 : (colors ? colors.bgTertiary : "#252136")
    readonly property color colText: tokens ? tokens.textPrimary : (colors ? colors.fg : "#e8e3f5")
    readonly property color colMuted: tokens ? tokens.textMuted : (colors ? colors.muted : "#9c95b0")
    readonly property color colAccent: tokens ? tokens.accent : (colors ? colors.accent : "#a77ef5")
    readonly property color colAccentAlt: tokens ? tokens.accentComplementary : (colors ? colors.accentComplementary : "#f57eb6")
    readonly property color colOutline: tokens ? tokens.outlineStrong : (colors ? colors.border : "#5c5375")
    readonly property color colOutlineContrast: tokens ? tokens.outlineContrast : "#0b0910"
    readonly property color colShadow: tokens ? tokens.hardShadowColor : "#b8000000"
    readonly property string fontDisplay: tokens ? tokens.displayFontFamily : "monospace"
    readonly property string fontBody: tokens ? tokens.fontFamily : "sans-serif"

    implicitWidth: 296
    implicitHeight: 268
    width: implicitWidth
    height: implicitHeight

    // Persisted widget preferences
    property string rooftop: "city"            // "city" | "damascus" | "cottage"
    property string paletteMode: "midnight"    // "midnight" | "matugen" | "dusk"
    property bool showCats: true
    property bool showShootingStars: true

    // Ephemeral UI / animation state
    property bool settingsOpen: false
    property real previewPhase: -1             // -1 = live astronomical date; 0..1 = manual preview
    property int animTick: 0
    property var nowMs: Date.now()
    property var engineState: null
    property bool _pendingAdvance: false

    readonly property var moonMetrics: Engine.getMoonMetrics(root.nowMs, root.previewPhase)

    function playTick() {
        if (root.pluginApi && typeof root.pluginApi.playUiSound === "function")
            root.pluginApi.playUiSound("ui-tick");
    }

    function persistPatch(patch) {
        if (root.pluginApi && typeof root.pluginApi.updateWidgetData === "function")
            root.pluginApi.updateWidgetData(patch);
    }

    function syncFromWidgetData() {
        const wd = (root.pluginApi && root.pluginApi.widgetData && typeof root.pluginApi.widgetData === "object")
            ? root.pluginApi.widgetData
            : root.widgetData;
        if (!wd || typeof wd !== "object")
            return;

        if (typeof wd.rooftop === "string" && (wd.rooftop === "city" || wd.rooftop === "damascus" || wd.rooftop === "cottage"))
            root.rooftop = wd.rooftop;
        if (typeof wd.palette === "string" && (wd.palette === "midnight" || wd.palette === "matugen" || wd.palette === "dusk"))
            root.paletteMode = wd.palette;
        if (typeof wd.showCats === "boolean")
            root.showCats = wd.showCats;
        if (typeof wd.showShootingStars === "boolean")
            root.showShootingStars = wd.showShootingStars;
    }

    function requestSceneRepaint(advanceSim) {
        if (advanceSim)
            root._pendingAdvance = true;
        if (sceneCanvas.available)
            sceneCanvas.requestPaint();
    }

    function stepPreviewPhase() {
        root.playTick();
        // Cycle through the 8 canonical phases, then return to Live (-1)
        const stops = [0.0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875];
        if (root.previewPhase < 0) {
            root.previewPhase = stops[0];
        } else {
            let nextIdx = -1;
            for (let i = 0; i < stops.length; i++) {
                if (Math.abs(root.previewPhase - stops[i]) < 0.02) {
                    nextIdx = i + 1;
                    break;
                }
            }
            root.previewPhase = (nextIdx >= 0 && nextIdx < stops.length) ? stops[nextIdx] : -1;
        }
        root.requestSceneRepaint(false);
    }

    Component.onCompleted: {
        root.engineState = Engine.createState();
        root.syncFromWidgetData();
        root.nowMs = Date.now();
        root.requestSceneRepaint(false);
    }

    onPluginApiChanged: {
        root.syncFromWidgetData();
        root.requestSceneRepaint(false);
    }

    onWidgetDataChanged: {
        root.syncFromWidgetData();
        root.requestSceneRepaint(false);
    }

    // Repaint when live Matugen tokens update
    onColSurface0Changed: if (root.paletteMode === "matugen") root.requestSceneRepaint(false)
    onColAccentChanged: if (root.paletteMode === "matugen") root.requestSceneRepaint(false)
    onColAccentAltChanged: if (root.paletteMode === "matugen") root.requestSceneRepaint(false)

    // Refresh real lunar timestamp immediately when desktop is uncovered
    onDesktopCoveredChanged: {
        if (!root.desktopCovered) {
            root.nowMs = Date.now();
            root.requestSceneRepaint(false);
        }
    }

    // Strict Eco / visibility-gated animation timer (~4.5 FPS crisp pixel cadence)
    Timer {
        id: animTimer
        interval: 220
        repeat: true
        running: root.visible && !root.ecoMax && !root.desktopCovered && !root.settingsOpen
        onTriggered: {
            root.animTick = (root.animTick + 1) % 100000;
            root.requestSceneRepaint(true);
        }
    }

    // Slow astronomical clock refresh (10 minutes; paused when desktopCovered)
    Timer {
        id: clockTimer
        interval: 600000
        repeat: true
        running: !root.desktopCovered
        onTriggered: {
            root.nowMs = Date.now();
            if (root.previewPhase < 0)
                root.requestSceneRepaint(false);
        }
    }

    // Neo-Cartoon hard offset shadow (kept strictly inside 296x268 bounds)
    Rectangle {
        x: 4
        y: 4
        width: 292
        height: 264
        radius: 10
        color: root.colShadow
    }

    // Main Neo-Cartoon card
    Rectangle {
        id: card
        x: 0
        y: 0
        width: 292
        height: 264
        radius: 10
        color: root.colSurface1
        border.width: 2
        border.color: root.colOutline
        clip: true

        // Pixel-art rooftop sky viewport (144x104 scaled 2x -> 288x208)
        Rectangle {
            id: viewportFrame
            x: 2
            y: 2
            width: 288
            height: 208
            radius: 8
            color: "#0a0e1e"
            clip: true

            Canvas {
                id: sceneCanvas
                x: 0
                y: 0
                width: Engine.PW
                height: Engine.PH
                transformOrigin: Item.TopLeft
                scale: 2
                smooth: false
                antialiasing: false
                renderTarget: Canvas.Image
                renderStrategy: Canvas.Immediate

                onAvailableChanged: {
                    if (available) {
                        if (root.engineState)
                            root.engineState._prevBuf = null;
                        requestPaint();
                    }
                }

                onPaint: {
                    try {
                        if (!root.engineState)
                            return;
                        const ctx = getContext("2d");
                        if (!ctx)
                            return;
                        const advanceNow = root._pendingAdvance;
                        root._pendingAdvance = false;
                        Engine.renderFrame(root.engineState, {
                            rooftop: root.rooftop,
                            palette: root.paletteMode,
                            showCats: root.showCats,
                            showShootingStars: root.showShootingStars,
                            animTick: root.animTick,
                            advance: advanceNow,
                            metrics: root.moonMetrics,
                            themeHints: {
                                surface0: root.colSurface0.toString(),
                                accent: root.colAccent.toString(),
                                accentAlt: root.colAccentAlt.toString()
                            }
                        });
                        Engine.paintCanvasRLE(root.engineState, ctx);
                    } catch (err) {
                        console.warn("pixel-moon onPaint error:", err);
                    }
                }
            }

            // Click sky to launch a shooting star (disabled during editMode)
            MouseArea {
                anchors.fill: parent
                enabled: !root.editMode && !root.settingsOpen
                cursorShape: root.showShootingStars ? Qt.PointingHandCursor : Qt.ArrowCursor
                onClicked: {
                    if (root.showShootingStars && root.engineState) {
                        root.playTick();
                        Engine.triggerMeteor(root.engineState);
                        root.requestSceneRepaint(false);
                    }
                }
            }

            // Subtle top-left badge when previewing manual phases
            Rectangle {
                visible: root.previewPhase >= 0 && !root.settingsOpen
                x: 8
                y: 8
                radius: 4
                width: previewBadgeText.implicitWidth + 12
                height: 18
                color: Qt.rgba(0.06, 0.08, 0.16, 0.82)
                border.width: 1
                border.color: root.colAccent

                Text {
                    id: previewBadgeText
                    anchors.centerIn: parent
                    text: "PREVIEW · CLICK LIVE"
                    font.family: root.fontDisplay
                    font.pixelSize: 9
                    font.bold: true
                    color: root.colAccent
                }

                MouseArea {
                    anchors.fill: parent
                    enabled: !root.editMode
                    cursorShape: Qt.PointingHandCursor
                    onClicked: {
                        root.playTick();
                        root.previewPhase = -1;
                        root.nowMs = Date.now();
                        root.requestSceneRepaint(false);
                    }
                }
            }

            // Compact in-card settings drawer overlay
            Rectangle {
                id: settingsDrawer
                anchors.fill: parent
                visible: root.settingsOpen
                color: Qt.rgba(0.07, 0.06, 0.11, 0.94)
                z: 10

                ColumnLayout {
                    anchors.fill: parent
                    anchors.margins: 12
                    spacing: 8

                    RowLayout {
                        Layout.fillWidth: true
                        Text {
                            text: "PIXEL MOON"
                            font.family: root.fontDisplay
                            font.pixelSize: 11
                            font.bold: true
                            color: root.colText
                            Layout.fillWidth: true
                        }
                        Text {
                            text: root.moonMetrics.daysToFull <= 0.6
                                ? "FULL TONIGHT"
                                : ("FULL IN " + root.moonMetrics.daysToFull + "D")
                            font.family: root.fontDisplay
                            font.pixelSize: 9
                            color: root.colAccent
                        }
                    }

                    // Rooftop selector
                    ColumnLayout {
                        Layout.fillWidth: true
                        spacing: 4
                        Text {
                            text: "ROOFTOP"
                            font.family: root.fontDisplay
                            font.pixelSize: 9
                            font.bold: true
                            color: root.colMuted
                        }
                        RowLayout {
                            Layout.fillWidth: true
                            spacing: 6
                            Repeater {
                                model: [
                                    { id: "city", label: "CITY" },
                                    { id: "damascus", label: "DAMASCUS" },
                                    { id: "cottage", label: "COTTAGE" }
                                ]
                                delegate: Rectangle {
                                    required property var modelData
                                    readonly property bool active: root.rooftop === modelData.id
                                    Layout.fillWidth: true
                                    height: 24
                                    radius: 5
                                    color: active ? root.colAccent : root.colSurface2
                                    border.width: 1
                                    border.color: active ? root.colOutlineContrast : root.colOutline

                                    Text {
                                        anchors.centerIn: parent
                                        text: modelData.label
                                        font.family: root.fontDisplay
                                        font.pixelSize: 9
                                        font.bold: true
                                        color: active ? root.colOutlineContrast : root.colText
                                    }

                                    MouseArea {
                                        anchors.fill: parent
                                        enabled: !root.editMode
                                        cursorShape: Qt.PointingHandCursor
                                        onClicked: {
                                            root.playTick();
                                            root.rooftop = modelData.id;
                                            root.persistPatch({ rooftop: modelData.id });
                                            root.requestSceneRepaint(false);
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Palette selector
                    ColumnLayout {
                        Layout.fillWidth: true
                        spacing: 4
                        Text {
                            text: "SKY PALETTE"
                            font.family: root.fontDisplay
                            font.pixelSize: 9
                            font.bold: true
                            color: root.colMuted
                        }
                        RowLayout {
                            Layout.fillWidth: true
                            spacing: 6
                            Repeater {
                                model: [
                                    { id: "midnight", label: "MIDNIGHT" },
                                    { id: "matugen", label: "MATUGEN" },
                                    { id: "dusk", label: "DUSK" }
                                ]
                                delegate: Rectangle {
                                    required property var modelData
                                    readonly property bool active: root.paletteMode === modelData.id
                                    Layout.fillWidth: true
                                    height: 24
                                    radius: 5
                                    color: active ? root.colAccent : root.colSurface2
                                    border.width: 1
                                    border.color: active ? root.colOutlineContrast : root.colOutline

                                    Text {
                                        anchors.centerIn: parent
                                        text: modelData.label
                                        font.family: root.fontDisplay
                                        font.pixelSize: 9
                                        font.bold: true
                                        color: active ? root.colOutlineContrast : root.colText
                                    }

                                    MouseArea {
                                        anchors.fill: parent
                                        enabled: !root.editMode
                                        cursorShape: Qt.PointingHandCursor
                                        onClicked: {
                                            root.playTick();
                                            root.paletteMode = modelData.id;
                                            root.persistPatch({ palette: modelData.id });
                                            root.requestSceneRepaint(false);
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Toggles row (Cats + Shooting Stars)
                    RowLayout {
                        Layout.fillWidth: true
                        spacing: 6

                        Rectangle {
                            Layout.fillWidth: true
                            height: 26
                            radius: 5
                            color: root.showCats ? root.colSurface2 : root.colSurface0
                            border.width: 1
                            border.color: root.showCats ? root.colAccent : root.colOutline

                            Text {
                                anchors.centerIn: parent
                                text: root.showCats ? "CATS: ON" : "CATS: OFF"
                                font.family: root.fontDisplay
                                font.pixelSize: 9
                                font.bold: true
                                color: root.showCats ? root.colText : root.colMuted
                            }

                            MouseArea {
                                anchors.fill: parent
                                enabled: !root.editMode
                                cursorShape: Qt.PointingHandCursor
                                onClicked: {
                                    root.playTick();
                                    root.showCats = !root.showCats;
                                    root.persistPatch({ showCats: root.showCats });
                                    root.requestSceneRepaint(false);
                                }
                            }
                        }

                        Rectangle {
                            Layout.fillWidth: true
                            height: 26
                            radius: 5
                            color: root.showShootingStars ? root.colSurface2 : root.colSurface0
                            border.width: 1
                            border.color: root.showShootingStars ? root.colAccent : root.colOutline

                            Text {
                                anchors.centerIn: parent
                                text: root.showShootingStars ? "METEORS: ON" : "METEORS: OFF"
                                font.family: root.fontDisplay
                                font.pixelSize: 9
                                font.bold: true
                                color: root.showShootingStars ? root.colText : root.colMuted
                            }

                            MouseArea {
                                anchors.fill: parent
                                enabled: !root.editMode
                                cursorShape: Qt.PointingHandCursor
                                onClicked: {
                                    root.playTick();
                                    root.showShootingStars = !root.showShootingStars;
                                    root.persistPatch({ showShootingStars: root.showShootingStars });
                                    root.requestSceneRepaint(false);
                                }
                            }
                        }
                    }

                    Item { Layout.fillHeight: true }
                }
            }
        }

        // Crisp 2px horizontal divider between diorama and HUD strip
        Rectangle {
            x: 2
            y: 210
            width: 288
            height: 2
            color: root.colOutline
        }

        // Bottom Lunar HUD strip
        RowLayout {
            x: 10
            y: 214
            width: 272
            height: 46
            spacing: 6

            ColumnLayout {
                Layout.fillWidth: true
                spacing: 1

                Text {
                    text: root.moonMetrics.name.toUpperCase()
                    font.family: root.fontDisplay
                    font.pixelSize: 11
                    font.bold: true
                    color: root.colText
                    elide: Text.ElideRight
                    Layout.fillWidth: true
                }

                Text {
                    text: "DAY " + root.moonMetrics.ageDays.toFixed(1) + " · " + root.moonMetrics.illumination + "% LIT"
                    font.family: root.fontBody
                    font.pixelSize: 10
                    color: root.colMuted
                    elide: Text.ElideRight
                    Layout.fillWidth: true
                }
            }

            // Phase scrub / live toggle button
            Rectangle {
                width: 52
                height: 26
                radius: 6
                color: root.previewPhase >= 0 ? root.colAccent : root.colSurface2
                border.width: 1
                border.color: root.previewPhase >= 0 ? root.colOutlineContrast : root.colOutline

                Text {
                    anchors.centerIn: parent
                    text: root.previewPhase >= 0 ? "NEXT" : "PHASE"
                    font.family: root.fontDisplay
                    font.pixelSize: 9
                    font.bold: true
                    color: root.previewPhase >= 0 ? root.colOutlineContrast : root.colText
                }

                MouseArea {
                    anchors.fill: parent
                    enabled: !root.editMode
                    cursorShape: Qt.PointingHandCursor
                    onClicked: root.stepPreviewPhase()
                }
            }

            // Settings drawer toggle button
            Rectangle {
                width: 28
                height: 26
                radius: 6
                color: root.settingsOpen ? root.colAccent : root.colSurface2
                border.width: 1
                border.color: root.settingsOpen ? root.colOutlineContrast : root.colOutline

                Text {
                    anchors.centerIn: parent
                    text: root.settingsOpen ? "×" : "⚙"
                    font.family: root.fontDisplay
                    font.pixelSize: 12
                    font.bold: true
                    color: root.settingsOpen ? root.colOutlineContrast : root.colText
                }

                MouseArea {
                    anchors.fill: parent
                    enabled: !root.editMode
                    cursorShape: Qt.PointingHandCursor
                    onClicked: {
                        root.playTick();
                        root.settingsOpen = !root.settingsOpen;
                    }
                }
            }
        }
    }
}
