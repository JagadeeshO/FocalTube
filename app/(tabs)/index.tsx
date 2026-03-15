import Slider from '@react-native-community/slider';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Dimensions,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { WebView } from 'react-native-webview';
import { setSession as storeSetSession, getSession } from '@/constants/sessionStore';

const SCREEN_HEIGHT = Dimensions.get('window').height;
const PANEL_HEIGHT = SCREEN_HEIGHT * 0.75;

const buildFocusScript = (session: any) => `
(function() {
  function isWatchPage()  { return location.pathname.startsWith('/watch'); }
  function isSearchPage() { return location.pathname.startsWith('/results'); }
  function isHomePage()   { 
    return location.pathname === '/' || location.pathname === '' || location.href.includes('m.youtube.com/?itct'); 
  }

  var session = ${JSON.stringify(session)};

  function hide(el) { if(el) el.style.setProperty('display','none','important'); }

  function hideDistractions() {
    [
      'ytm-reel-shelf-renderer', 
      'ytm-display-ad-renderer', 
      'ytm-promoted-video-renderer',
      'ytm-shelf-renderer',
      '#comments',
      'ytm-item-section-renderer[section-identifier="related-items"]',
      'ytm-pivots-wrapper' 
    ].forEach(function(sel){ 
      document.querySelectorAll(sel).forEach(function(el) { el.remove(); }); 
    });

    if (isHomePage() && session.intent === 'channel') {
      var feedContainers = document.querySelectorAll('ytm-rich-grid-renderer, ytm-single-column-browse-results-renderer, .tab-content');
      feedContainers.forEach(function(el) {
        el.innerHTML = '<div style="padding:80px 20px; text-align:center; font-family:sans-serif; color:#fff;"><h3 style="font-size:24px;">🎯 Focus Mode Active</h3><p style="color:#aaa;margin-top:8px;">Distractions are blocked.</p></div>';
      });
    }
  }

  function isAllowedChannel() {
    var path = location.pathname;
    var href = location.href;
    return session.allowedChannels.some(function(ch) {
      // ch is like https://m.youtube.com/@handle
      var handle = ch.replace('https://m.youtube.com', '').replace(/\\/+$/, '');
      return path.startsWith(handle) || href.includes(handle);
    });
  }

  function enforceChannelOnlyStrict() {
    var path = location.pathname;
    
    if (isSearchPage()) {
      document.body.innerHTML = '<div style="display:flex;justify-content:center;align-items:center;height:100vh;font-family:sans-serif;background:#111;color:#fff;"><div style="text-align:center;"><div style="font-size:48px;margin-bottom:16px;">🔒</div><h2>Search Disabled</h2><p style="color:#888;margin-top:8px;">Return to an allowed channel.</p></div></div>';
      return;
    }

    if (isHomePage() || path.startsWith('/shorts') || path.startsWith('/feed/')) {
      if (session.allowedChannels && session.allowedChannels.length > 0) {
        location.replace(session.allowedChannels[0]);
      }
      return;
    }

    if (!isWatchPage() && !isAllowedChannel()) {
      location.replace(session.allowedChannels[0]);
    }
  }

  function enforceFocus() {
    if (!session || !session.active) return;
    hideDistractions();
    if (session.intent === 'search') {
      if (!isSearchPage() && (isHomePage() || location.pathname.startsWith('/shorts'))) {
        location.replace('https://m.youtube.com/results?search_query=');
      }
    } else if (session.intent === 'channel') {
      enforceChannelOnlyStrict();
    }
  }

  enforceFocus();
  setInterval(enforceFocus, 300);
})();
true;
`;

export default function Index() {
  const [duration, setDuration]   = useState(25);
  const [intent, setIntent]       = useState<'search' | 'channel'>('search');
  const [channels, setChannels]   = useState('');
  const [session, setSessionState] = useState<any>(getSession());
  const [timeLeft, setTimeLeft]   = useState(0);
  const [panelOpen, setPanelOpen] = useState(true);

  const webRef    = useRef<any>(null);
  const timerRef  = useRef<any>(null);
  const endRef    = useRef(0);
  const slideAnim = useRef(new Animated.Value(PANEL_HEIGHT)).current;

  const openPanel = () => {
    setPanelOpen(true);
    Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 60, friction: 12 }).start();
  };

  const closePanel = () => {
    Animated.timing(slideAnim, { toValue: PANEL_HEIGHT, duration: 280, useNativeDriver: true }).start(() => setPanelOpen(false));
  };

  const updateSession = (s: any) => {
    setSessionState(s);
    storeSetSession(s);
  };

  const inject = (s: any) => {
    if (webRef.current && s) webRef.current.injectJavaScript(buildFocusScript(s));
  };

  useEffect(() => {
    if (session?.active) {
      clearInterval(timerRef.current);
      timerRef.current = setInterval(() => {
        const remaining = Math.max(0, endRef.current - Date.now());
        setTimeLeft(remaining);
        if (remaining <= 0) {
          clearInterval(timerRef.current);
          updateSession(null);
          openPanel();
          Alert.alert('🎉 Session Complete!', 'Great work! Stay focused!');
        }
      }, 1000);
    }
    return () => clearInterval(timerRef.current);
  }, [session]);

  // Animate panel on mount
  useEffect(() => {
    Animated.spring(slideAnim, { toValue: 0, useNativeDriver: true, tension: 60, friction: 12 }).start();
  }, []);

  const startSession = () => {
    if (intent === 'channel' && !channels.trim()) {
      Alert.alert('No Channels', 'Add at least one channel before starting.');
      return;
    }

    const allowed = channels
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean)
      .map(l => {
        if (l.startsWith('@')) return 'https://m.youtube.com/' + l;
        return l.startsWith('http') ? l : 'https://m.youtube.com/@' + l;
      });

    const now = Date.now();
    const totalMs = duration * 60000;
    endRef.current = now + totalMs;

    const s = { active: true, startTime: now, endTime: now + totalMs, duration, intent, allowedChannels: allowed };
    updateSession(s);
    setTimeLeft(totalMs);
    closePanel();

    setTimeout(() => {
      if (intent === 'channel' && allowed.length > 0) {
        webRef.current?.injectJavaScript(`location.replace("${allowed[0]}"); true;`);
      } else {
        webRef.current?.injectJavaScript(`location.replace("https://m.youtube.com/results?search_query="); true;`);
      }
      inject(s);
    }, 500);
  };

  const stopSession = () => {
    Alert.alert('Stop Session?', 'Are you sure you want to end your focus session?', [
      { text: 'Keep Going' },
      { text: 'Stop', style: 'destructive', onPress: () => { updateSession(null); openPanel(); } },
    ]);
  };

  const fmt = (ms: number) => {
    const m = Math.floor(ms / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <SafeAreaView style={st.safe}>
      <StatusBar barStyle="dark-content" />

      {/* Full-screen WebView */}
      <View style={st.webWrap}>
        <WebView
          ref={webRef}
          source={{ uri: 'https://m.youtube.com' }}
          userAgent="Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.6167.143 Mobile Safari/537.36"
          javaScriptEnabled
          domStorageEnabled
          style={st.webview}
          onNavigationStateChange={() => { if (session) inject(session); }}
        />

        {/* Floating bottom bar: timer + hamburger */}
        <View style={st.floatingBar} pointerEvents="box-none">
          {session && (
            <View style={st.timerPill}>
              <Text style={st.timerText}>{fmt(timeLeft)}</Text>
            </View>
          )}
          <View style={{ flex: 1 }} />
          <TouchableOpacity style={st.ham} onPress={openPanel} activeOpacity={0.8}>
            <Text style={st.hamIcon}>☰</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Bottom Sheet Panel */}
      {panelOpen && (
        <>
          {/* Backdrop */}
          <TouchableOpacity style={st.backdrop} activeOpacity={1} onPress={closePanel} />
          <Animated.View style={[st.sheet, { transform: [{ translateY: slideAnim }] }]}>
            {/* Drag Handle */}
            <View style={st.dragHandle} />

            <View style={st.sheetHeader}>
              <Text style={st.appName}>🎯 FocalTube</Text>
              <TouchableOpacity onPress={closePanel} style={st.closeBtn}>
                <Text style={st.closeIcon}>✕</Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false}>
              {session ? (
                // Active session view
                <View style={st.activeBox}>
                  <View style={st.activeIndicator}>
                    <Text style={st.activeIndicatorDot}>●</Text>
                    <Text style={st.activeLabel}>Focus Active</Text>
                  </View>
                  <Text style={st.bigTimer}>{fmt(timeLeft)}</Text>
                  <Text style={st.sessionMeta}>
                    {session.intent === 'channel'
                      ? `${session.allowedChannels.length} channel${session.allowedChannels.length !== 1 ? 's' : ''} allowed`
                      : 'Search only mode'}
                  </Text>
                  <TouchableOpacity style={st.stopBtn} onPress={stopSession} activeOpacity={0.8}>
                    <Text style={st.stopText}>⏹  Stop Session</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                // Setup view
                <>
                  <Text style={st.lbl}>Duration: <Text style={st.lblVal}>{duration} min</Text></Text>
                  <Slider
                    style={st.slider}
                    minimumValue={5}
                    maximumValue={120}
                    step={5}
                    value={duration}
                    onValueChange={v => setDuration(v)}
                    minimumTrackTintColor="#ef4444"
                    thumbTintColor="#ef4444"
                    maximumTrackTintColor="#333"
                  />

                  <Text style={st.lbl}>Mode</Text>
                  <View style={st.modeRow}>
                    <TouchableOpacity
                      style={[st.modeBtn, intent === 'search' && st.modeBtnOn]}
                      onPress={() => setIntent('search')}
                      activeOpacity={0.8}>
                      <Text style={st.modeBtnIcon}>🔍</Text>
                      <Text style={[st.modeBtnLabel, intent === 'search' && st.modeBtnLabelOn]}>Search Only</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[st.modeBtn, intent === 'channel' && st.modeBtnOn]}
                      onPress={() => setIntent('channel')}
                      activeOpacity={0.8}>
                      <Text style={st.modeBtnIcon}>📺</Text>
                      <Text style={[st.modeBtnLabel, intent === 'channel' && st.modeBtnLabelOn]}>Channel Only</Text>
                    </TouchableOpacity>
                  </View>

                  {intent === 'channel' && (
                    <>
                      <Text style={st.lbl}>Allowed Channels <Text style={st.lblHint}>(one per line)</Text></Text>
                      <TextInput
                        style={st.chInput}
                        multiline
                        value={channels}
                        onChangeText={setChannels}
                        placeholder={'@freecodecamp\n@fireship\n@veritasium'}
                        placeholderTextColor="#555"
                        textAlignVertical="top"
                      />
                    </>
                  )}

                  <TouchableOpacity style={st.startBtn} onPress={startSession} activeOpacity={0.85}>
                    <Text style={st.startText}>Start Focus Session 🚀</Text>
                  </TouchableOpacity>
                  <View style={{ height: 30 }} />
                </>
              )}
            </ScrollView>
          </Animated.View>
        </>
      )}
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000' },

  // WebView
  webWrap: { flex: 1, position: 'relative' },
  webview: { flex: 1 },

  // Floating bottom bar
  floatingBar: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    pointerEvents: 'box-none',
  },
  timerPill: {
    backgroundColor: '#ef4444',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 24,
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 8,
    elevation: 8,
  },
  timerText: { color: '#fff', fontWeight: '800', fontSize: 16, letterSpacing: 1 },
  ham: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.4,
    shadowRadius: 6,
    elevation: 6,
  },
  hamIcon: { color: '#fff', fontSize: 20 },

  // Backdrop
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.5)',
  },

  // Bottom Sheet
  sheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: SCREEN_HEIGHT * 0.78,
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingBottom: 20,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 20,
    elevation: 20,
  },
  dragHandle: {
    width: 40,
    height: 4,
    backgroundColor: '#ddd',
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 6,
  },
  sheetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: '#f0f0f0',
    marginBottom: 16,
  },
  appName: { fontSize: 22, fontWeight: '800', color: '#111' },
  closeBtn: { padding: 6 },
  closeIcon: { fontSize: 20, color: '#aaa' },

  // Active session
  activeBox: { alignItems: 'center', paddingTop: 30 },
  activeIndicator: { flexDirection: 'row', alignItems: 'center', marginBottom: 16 },
  activeIndicatorDot: { color: '#22c55e', fontSize: 12, marginRight: 6 },
  activeLabel: { color: '#555', fontSize: 14, fontWeight: '600' },
  bigTimer: { fontSize: 64, fontWeight: '800', color: '#111', letterSpacing: -2, marginBottom: 8 },
  sessionMeta: { color: '#888', fontSize: 13, marginBottom: 32 },
  stopBtn: {
    backgroundColor: '#f3f4f6',
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 32,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  stopText: { color: '#374151', fontWeight: '700', fontSize: 16 },

  // Setup form
  lbl: { fontWeight: '700', fontSize: 15, color: '#111', marginTop: 18, marginBottom: 6 },
  lblVal: { color: '#ef4444' },
  lblHint: { fontWeight: '400', color: '#aaa', fontSize: 13 },
  slider: { width: '100%', height: 36, marginBottom: 4 },

  modeRow: { flexDirection: 'row', gap: 10, marginBottom: 4 },
  modeBtn: {
    flex: 1,
    paddingVertical: 14,
    paddingHorizontal: 8,
    borderWidth: 1.5,
    borderRadius: 12,
    alignItems: 'center',
    borderColor: '#e5e7eb',
    backgroundColor: '#fafafa',
  },
  modeBtnOn: { backgroundColor: '#fff1f1', borderColor: '#ef4444' },
  modeBtnIcon: { fontSize: 22, marginBottom: 4 },
  modeBtnLabel: { fontSize: 13, fontWeight: '600', color: '#555' },
  modeBtnLabelOn: { color: '#ef4444' },

  chInput: {
    borderWidth: 1.5,
    borderColor: '#e5e7eb',
    borderRadius: 12,
    height: 110,
    padding: 12,
    fontSize: 14,
    color: '#111',
    backgroundColor: '#fafafa',
    marginTop: 4,
  },

  startBtn: {
    backgroundColor: '#ef4444',
    padding: 18,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 24,
    shadowColor: '#ef4444',
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  startText: { color: '#fff', fontWeight: '800', fontSize: 16 },
});