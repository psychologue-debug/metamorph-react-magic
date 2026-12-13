# Vérifier et rétablir la création de partie

## Constat vérifié
- Deux contrôles successifs indiquent que Lovable Cloud démarre ou applique des changements : sa disponibilité normale n’est pas confirmée.
- « Créer une partie » enregistre une session dans `game_sessions`. Si cette opération échoue, le jeu affiche une erreur générique, sans distinguer les causes.
- L’indisponibilité du Cloud est une piste cohérente, mais la cause exacte de ton erreur n’est pas encore confirmée. Les permissions de la table n’ont pas pu être vérifiées.

## Plan
1. Revérifier l’état de Lovable Cloud avant toute intervention. Ne pas modifier le jeu ni ses permissions pour contourner un service encore en démarrage.
2. Une fois le service disponible, vérifier en lecture seule l’accès à `game_sessions`, ses permissions et ses règles d’accès.
3. Tester la création d’une partie depuis le jeu, puis vérifier que le salon et son code s’affichent et que la session est bien enregistrée. Nettoyer uniquement la session de test créée.
4. Corriger uniquement la cause confirmée, si une correction est nécessaire. Si le Cloud reste indisponible, signaler ce blocage et déterminer l’action de rétablissement appropriée, avec autorisation préalable si elle est requise.

## Critère de réussite
« Créer une partie » ouvre un salon avec un code de partie, sans erreur, et la session est enregistrée.

## Détails techniques
- Aucun changement de code, de permissions ou de données n’a été effectué pendant cette vérification.
- Ne pas élargir les droits d’accès sans avoir inspecté les droits existants et les politiques de la table.
