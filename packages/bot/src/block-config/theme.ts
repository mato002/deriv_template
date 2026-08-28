import * as Blockly from 'blockly';

export const createBotTheme = (is_dark: boolean) =>
    Blockly.Theme.defineTheme('botTheme', {
        name: 'botTheme',
        base: is_dark ? Blockly.Themes.Zelos : Blockly.Themes.Classic,
        componentStyles: {
            workspaceBackgroundColour: is_dark ? '#0e1720' : '#f5f7fa',
            toolboxBackgroundColour: is_dark ? '#151e27' : '#ffffff',
            toolboxForegroundColour: is_dark ? '#c2c2c2' : '#333333',
            flyoutBackgroundColour: is_dark ? '#1a242e' : '#f0f4f7',
            flyoutForegroundColour: is_dark ? '#cccccc' : '#333333',
            flyoutOpacity: 0.96,
            scrollbarColour: is_dark ? '#3a4550' : '#c0c6cc',
            insertionMarkerColour: '#00e5c0',
            insertionMarkerOpacity: 0.4,
            markerColour: '#00e5c0',
            cursorColour: '#00e5c0',
        },
    });
