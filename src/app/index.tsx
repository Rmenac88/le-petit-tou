import React, { useState } from 'react';
import { BackHandler, StyleSheet, View } from 'react-native';

import FloatingDock, { TabType } from '@/components/FloatingDock';
import HomeViewScreen from '@/components/views/HomeView';
import SearchViewScreen from '@/components/views/SearchView';
import MapViewScreen from '@/components/views/MapView';
import OffersViewScreen from '@/components/views/OffersView';
import ProfileViewScreen from '@/components/views/ProfileView';
import AgendaViewScreen from '@/components/views/AgendaView';

import ErrorBoundary from '@/components/ErrorBoundary';
import { configurePush, resyncPushRegistration, useNotificationNavigation } from '@/lib/pushNotifications';
import { Brand } from '../constants/brand';
import { mark } from '@/lib/startupTrace';
import { discountCardsStore } from '@/lib/discountCardsStore';
// Les onglets déjà ouverts restent montés (changement d'onglet instantané). Sans React.memo et sans fonctions stables,
// CHAQUE changement d'onglet redessinait tous ces écrans (accueil, carte, recherche…) : plus on naviguait, plus chaque
// toucher devenait lent. Désormais un écran ne se redessine que si ce qu'on lui passe change vraiment.
const HomeView = React.memo(HomeViewScreen);
const SearchView = React.memo(SearchViewScreen);
const MapView = React.memo(MapViewScreen);
const OffersView = React.memo(OffersViewScreen);
const ProfileView = React.memo(ProfileViewScreen);
const AgendaView = React.memo(AgendaViewScreen);

export default function HomeScreen() {
  mark('home-screen-render');
  const [activeTab, setActiveTab] = useState<TabType>('home');
  const [focusedSpotId, setFocusedSpotId] = useState<string | null>(null);
  const [isDockVisible, setIsDockVisible] = useState(true);
  const [hasVisitedMap, setHasVisitedMap] = useState(false);
  const [hasVisitedSearch, setHasVisitedSearch] = useState(false);
  const [hasVisitedOffers, setHasVisitedOffers] = useState(false);
  const [hasVisitedProfile, setHasVisitedProfile] = useState(false);
  // Le profil s'ouvre depuis le bouton en haut à droite : « Retour » ramène à l'onglet d'où l'on vient
  const [tabBeforeProfile, setTabBeforeProfile] = useState<TabType>('home');
  const [hasVisitedAgenda, setHasVisitedAgenda] = useState(false);

  React.useEffect(() => {
    // Diagnostic (appui long sur « LE PETIT TOU ») : moment où chaque onglet est affiché pour la première fois
    mark(`onglet-${activeTab}-affiche`);
    setIsDockVisible(true);
    if (activeTab === 'map') setHasVisitedMap(true);
    if (activeTab === 'search') setHasVisitedSearch(true);
    if (activeTab === 'offers') setHasVisitedOffers(true);
    if (activeTab === 'profile') setHasVisitedProfile(true);
    if (activeTab === 'agenda') setHasVisitedAgenda(true);
  }, [activeTab]);

  // Bouton retour Android : revient à l'écran précédent / à l'accueil avant de quitter l'appli
  React.useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (activeTab === 'profile') {
        setActiveTab(tabBeforeProfile);
        return true;
      }
      if (activeTab !== 'home') {
        setActiveTab('home');
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [activeTab, tabBeforeProfile]);

  // Notifications : canal/affichage au démarrage, rafraîchissement du jeton, ouverture du bon écran au toucher.
  // Puis, une fois l'accueil affiché, préchargement discret des offres : l'onglet « - % » s'ouvre déjà rempli.
  React.useEffect(() => {
    const t = setTimeout(() => {
      configurePush().then(resyncPushRegistration);
      discountCardsStore.start();
    }, 1500);
    return () => clearTimeout(t);
  }, []);
  useNotificationNavigation((target) => {
    if (target.tab === 'map' && target.spotId) {
      setFocusedSpotId(target.spotId);
      setHasVisitedMap(true);
    }
    setActiveTab(target.tab);
  });

  // Fonctions stables (mêmes d'un affichage à l'autre) : elles lisent l'onglet courant dans une référence
  const activeTabRef = React.useRef(activeTab);
  activeTabRef.current = activeTab;
  const tabBeforeProfileRef = React.useRef(tabBeforeProfile);
  tabBeforeProfileRef.current = tabBeforeProfile;

  const openProfile = React.useCallback(() => {
    const current = activeTabRef.current;
    setTabBeforeProfile(current === 'profile' ? tabBeforeProfileRef.current : current);
    setActiveTab('profile');
  }, []);

  const goBackFromProfile = React.useCallback(() => setActiveTab(tabBeforeProfileRef.current), []);

  const handleSelectSpotForMap = React.useCallback((id: string) => {
    setFocusedSpotId(id);
    setHasVisitedMap(true);
    setActiveTab('map');
  }, []);

  const handleHomeChangeTab = React.useCallback(
    (tab: TabType) => (tab === 'profile' ? openProfile() : setActiveTab(tab)),
    [openProfile]
  );
  const clearFocusedSpot = React.useCallback(() => setFocusedSpotId(null), []);
  const onDockPress = React.useCallback((tab: TabType) => {
    mark(`onglet-${tab}-clic`);
    setActiveTab(tab);
  }, []);

  return (
    <View style={styles.container}>
      {/* Screen Content: Persistent 0ms Tab Views */}
      <View style={styles.contentContainer}>
        {/* Home Tab */}
        <View
          pointerEvents={activeTab === 'home' ? 'auto' : 'none'}
          style={[
            styles.tabViewWrapper,
            activeTab === 'home' ? styles.tabViewActive : styles.tabViewHidden,
          ]}
        >
          <View style={styles.column}>
            <ErrorBoundary scope="HomeView" compact><HomeView
              onChangeTab={handleHomeChangeTab}
              onToggleDock={setIsDockVisible}
              onSelectSpot={handleSelectSpotForMap}
            /></ErrorBoundary>
          </View>
        </View>

        {/* Search Tab (Mounted on first visit, then kept in memory for 0ms switch) */}
        {hasVisitedSearch && (
          <View
            pointerEvents={activeTab === 'search' ? 'auto' : 'none'}
            style={[
              styles.tabViewWrapper,
              activeTab === 'search' ? styles.tabViewActive : styles.tabViewHidden,
            ]}
          >
            <View style={styles.column}>
              <ErrorBoundary scope="SearchView" compact><SearchView onSelectSpot={handleSelectSpotForMap} onToggleDock={setIsDockVisible} onOpenProfile={openProfile} /></ErrorBoundary>
            </View>
          </View>
        )}

        {/* Map Tab (Mounted on first visit, then kept in memory for 0ms switch) */}
        {hasVisitedMap && (
          <View
            pointerEvents={activeTab === 'map' ? 'auto' : 'none'}
            style={[
              styles.tabViewWrapper,
              activeTab === 'map' ? styles.tabViewActive : styles.tabViewHidden,
            ]}
          >
            <ErrorBoundary scope="MapView"><MapView
              focusedSpotId={focusedSpotId}
              clearFocusedSpot={clearFocusedSpot}
              onToggleDock={setIsDockVisible}
              onChangeTab={setActiveTab}
            /></ErrorBoundary>
          </View>
        )}

        {/* Offers Tab (« - % » : offres et réductions) */}
        {hasVisitedOffers && (
          <View
            pointerEvents={activeTab === 'offers' ? 'auto' : 'none'}
            style={[
              styles.tabViewWrapper,
              activeTab === 'offers' ? styles.tabViewActive : styles.tabViewHidden,
            ]}
          >
            <View style={styles.column}>
              <ErrorBoundary scope="OffersView" compact><OffersView onSelectSpot={handleSelectSpotForMap} onOpenProfile={openProfile} onToggleDock={setIsDockVisible} /></ErrorBoundary>
            </View>
          </View>
        )}

        {/* Profile (bouton en haut à droite) : niveau, carte, listes, réglages */}
        {hasVisitedProfile && (
          <View
            pointerEvents={activeTab === 'profile' ? 'auto' : 'none'}
            style={[
              styles.tabViewWrapper,
              activeTab === 'profile' ? styles.tabViewActive : styles.tabViewHidden,
            ]}
          >
            <View style={styles.column}>
              <ErrorBoundary scope="ProfileView" compact>
                <ProfileView
                  onBack={goBackFromProfile}
                  onSelectSpot={handleSelectSpotForMap}
                  onToggleDock={activeTab === 'profile' ? setIsDockVisible : undefined}
                />
              </ErrorBoundary>
            </View>
          </View>
        )}

        {/* Agenda Tab (Mounted on first visit, then kept in memory for 0ms switch) */}
        {hasVisitedAgenda && (
          <View
            pointerEvents={activeTab === 'agenda' ? 'auto' : 'none'}
            style={[
              styles.tabViewWrapper,
              activeTab === 'agenda' ? styles.tabViewActive : styles.tabViewHidden,
            ]}
          >
            <View style={styles.column}>
              <ErrorBoundary scope="AgendaView" compact><AgendaView onToggleDock={setIsDockVisible} onSelectSpot={handleSelectSpotForMap} onOpenProfile={openProfile} /></ErrorBoundary>
            </View>
          </View>
        )}
      </View>

      {/* Floating Tab Navigation */}
      <FloatingDock activeTab={activeTab} onChangeTab={onDockPress} visible={isDockVisible} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Brand.bg,
    position: 'relative',
    width: '100%',
    overflow: 'hidden',
  },
  contentContainer: {
    flex: 1,
    paddingBottom: 0,
    width: '100%',
    overflow: 'hidden',
  },
  glow: {
    position: 'absolute',
    opacity: 0.6,
  },
  glowRed: {
    top: -120,
    left: -120,
    width: 320,
    height: 320,
  },
  glowGold: {
    bottom: 0,
    right: -140,
    width: 360,
    height: 360,
  },
  // Colonne de lecture centrée sur tablette et bureau (la carte reste pleine largeur)
  column: {
    flex: 1,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  tabViewWrapper: {
    ...StyleSheet.absoluteFill,
  },
  tabViewActive: {
    zIndex: 1,
    opacity: 1,
  },
  tabViewHidden: {
    zIndex: 0,
    opacity: 0,
  },
});


