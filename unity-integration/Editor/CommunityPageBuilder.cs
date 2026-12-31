#if UNITY_EDITOR
using UnityEditor;
using UnityEngine;

namespace MiniMyths.Community.Editor
{
    public static class CommunityPageBuilder
    {
        [MenuItem("Mini Myths/Community/Rebuild Community Page Prefab")]
        public static void BuildCommunityPageInScene()
        {
            var existing = Object.FindFirstObjectByType<CommunityPage>();
            if (existing != null)
            {
                Debug.Log("[CommunityPageBuilder] CommunityPage already exists in scene.");
                Selection.activeObject = existing.gameObject;
                return;
            }

            var root = new GameObject("MiniMythsCommunityPage");
            root.AddComponent<CommunitySessionService>();
            root.AddComponent<CommunityPage>();
            Undo.RegisterCreatedObjectUndo(root, "Create Mini Myths CommunityPage");
            Selection.activeObject = root;
            Debug.Log("[CommunityPageBuilder] Created MiniMythsCommunityPage ready for UniWebView 6.");
        }
    }
}
#endif
