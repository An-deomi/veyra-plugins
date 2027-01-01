import QtQuick
import QtQuick.Layouts
import "PixelTerrariumEngine.js" as Engine

// Pixel Terrarium — Veyra v2 Desktop & Lock-Screen Widget Plugin
// Procedural pixel-art miniature biomes (Moss Jar, Koi Tank, Desert Dome)
// reactive to real time-of-day lighting with click-to-feed / spark interaction.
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
    property string biome: "moss"          // "moss" | "aquarium" | "desert"
    property string timeMode: "auto"       // "auto" | "day" | "dusk" | "night"
    property string paletteMode: "natural" // "natural" | "matugen"
    property bool showCritters: true

    // Ephemeral UI / simulation state
    property bool settingsOpen: false
    property int animTick: 0
    property int currentHour: (new Date()).getHours()
    property var engineState: null
    property bool _pendingAdvance: false

    readonly property string activeTimePhase: Engine.resolveTimePhase(root.timeMode, root.currentHour)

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

        if (typeof wd.biome === "string" && (wd.biome === "moss" || wd.biome === "aquarium" || wd.biome === "desert"))
            root.biome = wd.biome;
        if (typeof wd.timeMode === "string" && (wd.timeMode === "auto" || wd.timeMode === "day" || wd.timeMode === "dusk" || wd.timeMode === "night"))
            root.timeMode = wd.timeMode;
        if (typeof wd.palette === "string" && (wd.palette === "natural" || wd.palette === "matugen"))
            root.paletteMode = wd.palette;
        if (typeof wd.showCritters === "boolean")
            root.showCritters = wd.showCritters;
    }

    function requestSceneRepaint(advanceSim) {
        if (advanceSim)
            root._pendingAdvance = true;
        if (sceneCanvas.available)
            sceneCanvas.requestPaint();
    }

    function triggerFeed(normX) {
        if (!root.engineState)
            return;
        root.playTick();
        Engine.dropInteraction(root.engineState, normX);
        root.requestSceneRepaint(false);
    }

    Component.onCompleted: {
        root.engineState = Engine.createState();
        root.syncFromWidgetData();
        root.currentHour = (new Date()).getHours();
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

    onColSurface0Changed: if (root.paletteMode === "matugen") root.requestSceneRepaint(false)
    onColAccentChanged: if (root.paletteMode === "matugen") root.requestSceneRepaint(false)
    onColAccentAltChanged: if (root.paletteMode === "matugen") root.requestSceneRepaint(false)

    onDesktopCoveredChanged: {
        if (!root.desktopCovered) {
            root.currentHour = (new Date()).getHours();
            root.requestSceneRepaint(false);
        }
    }

    // Strict Eco / visibility-gated animation timer (~5.5 FPS crisp pixel cadence)
    Timer {
        id: animTimer
        interval: 180
        repeat: true
        running: root.visible && !root.ecoMax && !root.desktopCovered && !root.settingsOpen
        onTriggered: {
            root.animTick = (root.animTick + 1) % 100000;
            root.requestSceneRepaint(true);
        }
    }

    // Slow time-of-day refresh (5 min; paused while desktopCovered)
    Timer {
        id: clockTimer
        interval: 300000
        repeat: true
        running: !root.desktopCovered
        onTriggered: {
            const h = (new Date()).getHours();
            if (h !== root.currentHour) {
                root.currentHour = h;
                if (root.timeMode === "auto")
                    root.requestSceneRepaint(false);
            }
        }
    }

    // Neo-Cartoon hard offset shadow inside 296x268 bounds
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

        // Pixel-art terrarium viewport (144x104 scaled 2x -> 288x208)
        Rectangle {
            id: viewportFrame
            x: 2
            y: 2
            width: 288
            height: 208
            radius: 8
            color: "#101420"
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
                            biome: root.biome,
                            timePhase: root.activeTimePhase,
                            palette: root.paletteMode,
                            showCritters: root.showCritters,
                            animTick: root.animTick,
                            advance: advanceNow,
                            themeHints: {
                                surface0: root.colSurface0.toString(),
                                accent: root.colAccent.toString(),
                                accentAlt: root.colAccentAlt.toString()
                            }
                        });
                        Engine.paintCanvasRLE(root.engineState, ctx);
                    } catch (err) {
                        console.warn("pixel-terrarium onPaint error:", err);
                    }
                }
            }

            // Click inside glass to drop food / firefly sparks / shimmer
            MouseArea {
                anchors.fill: parent
                enabled: !root.editMode && !root.settingsOpen
                cursorShape: Qt.PointingHandCursor
                onClicked: (mouse) => {
                    root.triggerFeed(width > 0 ? (mouse.x / width) : 0.5);
                }
            }

            // Compact in-card settings drawer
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

                    Text {
                        text: "PIXEL TERRARIUM"
                        font.family: root.fontDisplay
                        font.pixelSize: 11
                        font.bold: true
                        color: root.colText
                    }

                    // Biome selector
                    ColumnLayout {
                        Layout.fillWidth: true
                        spacing: 4
                        Text {
                            text: "BIOME"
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
                                    { id: "moss", label: "MOSS JAR" },
                                    { id: "aquarium", label: "KOI TANK" },
                                    { id: "desert", label: "DESERT" }
                                ]
                                delegate: Rectangle {
                                    required property var modelData
                                    readonly property bool active: root.biome === modelData.id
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
                                            root.biome = modelData.id;
                                            root.persistPatch({ biome: modelData.id });
                                            root.requestSceneRepaint(false);
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Time of day lighting selector
                    ColumnLayout {
                        Layout.fillWidth: true
                        spacing: 4
                        Text {
                            text: "LIGHTING"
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
                                    { id: "auto", label: "AUTO" },
                                    { id: "day", label: "DAY" },
                                    { id: "dusk", label: "DUSK" },
                                    { id: "night", label: "NIGHT" }
                                ]
                                delegate: Rectangle {
                                    required property var modelData
                                    readonly property bool active: root.timeMode === modelData.id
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
                                            root.timeMode = modelData.id;
                                            root.persistPatch({ timeMode: modelData.id });
                                            root.requestSceneRepaint(false);
                                        }
                                    }
                                }
                            }
                        }
                    }

                    // Palette + Critters toggles
                    RowLayout {
                        Layout.fillWidth: true
                        spacing: 6

                        Rectangle {
                            Layout.fillWidth: true
                            height: 26
                            radius: 5
                            color: root.colSurface2
                            border.width: 1
                            border.color: root.paletteMode === "matugen" ? root.colAccent : root.colOutline

                            Text {
                                anchors.centerIn: parent
                                text: root.paletteMode === "matugen" ? "THEME: MATUGEN" : "THEME: NATURAL"
                                font.family: root.fontDisplay
                                font.pixelSize: 9
                                font.bold: true
                                color: root.colText
                            }

                            MouseArea {
                                anchors.fill: parent
                                enabled: !root.editMode
                                cursorShape: Qt.PointingHandCursor
                                onClicked: {
                                    root.playTick();
                                    root.paletteMode = root.paletteMode === "natural" ? "matugen" : "natural";
                                    root.persistPatch({ palette: root.paletteMode });
                                    root.requestSceneRepaint(false);
                                }
                            }
                        }

                        Rectangle {
                            Layout.fillWidth: true
                            height: 26
                            radius: 5
                            color: root.showCritters ? root.colSurface2 : root.colSurface0
                            border.width: 1
                            border.color: root.showCritters ? root.colAccent : root.colOutline

                            Text {
                                anchors.centerIn: parent
                                text: root.showCritters ? "CRITTERS: ON" : "CRITTERS: OFF"
                                font.family: root.fontDisplay
                                font.pixelSize: 9
                                font.bold: true
                                color: root.showCritters ? root.colText : root.colMuted
                            }

                            MouseArea {
                                anchors.fill: parent
                                enabled: !root.editMode
                                cursorShape: Qt.PointingHandCursor
                                onClicked: {
                                    root.playTick();
                                    root.showCritters = !root.showCritters;
                                    root.persistPatch({ showCritters: root.showCritters });
                                    root.requestSceneRepaint(false);
                                }
                            }
                        }
                    }

                    Item { Layout.fillHeight: true }
                }
            }
        }

        // Crisp 2px horizontal divider
        Rectangle {
            x: 2
            y: 210
            width: 288
            height: 2
            color: root.colOutline
        }

        // Bottom Terrarium HUD strip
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
                    text: Engine.biomeLabel(root.biome)
                    font.family: root.fontDisplay
                    font.pixelSize: 11
                    font.bold: true
                    color: root.colText
                    elide: Text.ElideRight
                    Layout.fillWidth: true
                }

                Text {
                    text: Engine.timePhaseLabel(root.activeTimePhase) + (root.timeMode === "auto" ? " · LIVE" : "")
                    font.family: root.fontBody
                    font.pixelSize: 10
                    color: root.colMuted
                    elide: Text.ElideRight
                    Layout.fillWidth: true
                }
            }

            // Quick interactive Feed / Spark button
            Rectangle {
                width: 52
                height: 26
                radius: 6
                color: root.colSurface2
                border.width: 1
                border.color: root.colOutline

                Text {
                    anchors.centerIn: parent
                    text: root.biome === "aquarium" ? "FEED" : "SPARK"
                    font.family: root.fontDisplay
                    font.pixelSize: 9
                    font.bold: true
                    color: root.colText
                }

                MouseArea {
                    anchors.fill: parent
                    enabled: !root.editMode
                    cursorShape: Qt.PointingHandCursor
                    onClicked: root.triggerFeed(0.5)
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
