# Source provenance and modifications

## OpenTeam

The OpenTeam sources come from version 0.0.21, commit `3318520cfe6559d9f50a25ba9841115cd6f26648`, under GNU GPL version 3 only.

The client core, contracts and rendering logic support this independent Android interface. Compatibility exports preserve the Android client type and its plain text and rich message imports. Incremental response handling follows upstream 0.0.21. The web provider contracts also include Tavily support implemented in the server extensions. Other server modifications are documented separately in [the extension guide](../server-extension/README.md) and applied by its script.

## noVNC

The noVNC sources are based on version 1.6.0 under MPL 2.0 and the included component licenses.

The video decoder capability probe has a timeout and tolerates failure so that missing or unresponsive WebCodecs support cannot block startup or the computer view. The app loads the computer view on demand. Original license texts and author attribution are preserved.

This source distribution does not imply an official Android release by either upstream project.
