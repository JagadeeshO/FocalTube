import Slider from '@react-native-community/slider';
import React, { useEffect, useRef, useState } from 'react';
import {
  Alert, SafeAreaView, ScrollView, StatusBar,
  StyleSheet, Text, TextInput, TouchableOpacity, View
} from 'react-native';
import { WebView } from 'react-native-webview';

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
    // 1. Target and REMOVE Mobile Distractions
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

    // 2. The Nuclear Home Feed Fix (Overwrites content)
    if (isHomePage()) {
      var feedContainers = document.querySelectorAll('ytm-rich-grid-renderer, ytm-single-column-browse-results-renderer, .tab-content');
      feedContainers.forEach(function(el) {
        el.innerHTML = '<div style="padding:100px 20px; text-align:center; font-family:sans-serif;"><h3>🎯 Focus Mode Active</h3><p>Distractions are blocked.</p></div>';
      });
    }
  }

  function enforceChannelOnlyStrict() {
    var path = location.pathname;
    
    if (isSearchPage()) {
      document.body.innerHTML = '<div style="display:flex;justify-content:center;align-items:center;height:100vh;font-family:sans-serif;background:#fff;"><h2>🔒 Search Disabled</h2></div>';
      return;
    }

    if (isHomePage() || path.startsWith('/shorts') || path.startsWith('/feed/')) {
      if (session.allowedChannels && session.allowedChannels.length > 0) {
        location.replace(session.allowedChannels[0]);
      }
      return;
    }

    if (!isWatchPage()) {
       var isAllowed = session.allowedChannels.some(function(ch) {
         return path.includes(ch) || ch.includes(path);
       });
       if (!isAllowed) {
         location.replace(session.allowedChannels[0]);
       }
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
  setInterval(enforceFocus, 300); // Faster check for better locking
})();
true;
`;

export default function Index() {
  const [duration, setDuration]   = useState(25);
  const [intent, setIntent]       = useState('search');
  const [channels, setChannels]   = useState('');
  const [session, setSession]     = useState<any>(null);
  const [timeLeft, setTimeLeft]   = useState(0);
  const [panelOpen, setPanelOpen] = useState(true);

  const webRef   = useRef<any>(null);
  const timerRef = useRef<any>(null);
  const endRef   = useRef(0);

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
          setSession(null);
          setPanelOpen(true);
          Alert.alert('🎉 Session Complete!', 'Stay focused!');
        }
      }, 1000);
    }
    return () => clearInterval(timerRef.current);
  }, [session]);

  const startSession = () => {
    if (intent === 'channel' && !channels.trim()) {
      Alert.alert('Error', 'Add at least one channel.');
      return;
    }

    const allowed = channels.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
      if (l.startsWith('@')) return 'https://m.youtube.com/' + l;
      return l.startsWith('http') ? l : 'https://m.youtube.com/@' + l;
    });

    const now = Date.now();
    const totalMs = duration * 60000;
    endRef.current = now + totalMs;

    const s = { active: true, startTime: now, duration, intent, allowedChannels: allowed };
    setSession(s);
    setTimeLeft(totalMs);
    setPanelOpen(false);
    
    setTimeout(() => {
      if (intent === 'channel') {
        webRef.current?.injectJavaScript(`location.replace("${allowed[0]}"); true;`);
      } else {
        webRef.current?.injectJavaScript(`location.replace("https://m.youtube.com/results?search_query="); true;`);
      }
      inject(s);
    }, 500);
  };

  const fmt = (ms: number) => {
    const m = Math.floor(ms / 60000);
    const s = Math.floor((ms % 60000) / 1000);
    return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
  };

  return (
    <SafeAreaView style={st.safe}>
      <StatusBar barStyle="dark-content" />
      <View style={st.root}>
        <View style={st.webWrap}>
          <WebView
            ref={webRef}
            source={{ uri: 'https://m.youtube.com' }}
            userAgent="Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.6167.143 Mobile Safari/537.36"
            javaScriptEnabled
            domStorageEnabled
            onNavigationStateChange={() => { if (session) inject(session); }}
          />
          {session && (
            <View style={st.pill}>
              <Text style={st.pillTime}>{fmt(timeLeft)}</Text>
            </View>
          )}
          <TouchableOpacity style={st.ham} onPress={() => setPanelOpen(true)}>
            <Text style={st.hamIcon}>☰</Text>
          </TouchableOpacity>
        </View>

        {panelOpen && (
          <View style={st.panel}>
            <View style={st.panelHead}>
              <Text style={st.appName}>🎯 FocalTube</Text>
              <TouchableOpacity onPress={() => setPanelOpen(false)}>
                <Text style={st.close}>✕</Text>
              </TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {session ? (
                <View style={st.activeBox}>
                  <Text style={st.activeLabel}>Focus Active 🔒</Text>
                  <Text style={st.bigTimer}>{fmt(timeLeft)}</Text>
                  <TouchableOpacity 
                    style={[st.startBtn, { backgroundColor: '#374151', width: '100%' }]} 
                    onPress={() => {
                      Alert.alert("Stop?", "End focus session?", [
                        { text: "No" },
                        { text: "Yes", onPress: () => { setSession(null); setPanelOpen(true); } }
                      ]);
                    }}
                  >
                    <Text style={st.startTxt}>Stop Focus</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <>
                  <Text style={st.lbl}>Duration: {duration} min</Text>
                  <Slider
                    style={st.slider}
                    minimumValue={5} maximumValue={120} step={5}
                    value={duration} onValueChange={setDuration}
                    minimumTrackTintColor="#ef4444"
                    thumbTintColor="#ef4444"
                  />
                  <View style={st.modeRow}>
                    <TouchableOpacity style={[st.modeBtn, intent==='search' && st.modeBtnOn]} onPress={() => setIntent('search')}>
                      <Text style={intent === 'search' ? {color: '#ef4444'} : {}}>Search Only</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[st.modeBtn, intent==='channel' && st.modeBtnOn]} onPress={() => setIntent('channel')}>
                      <Text style={intent === 'channel' ? {color: '#ef4444'} : {}}>Channel Only</Text>
                    </TouchableOpacity>
                  </View>
                  {intent === 'channel' && (
                    <TextInput
                      style={st.chInput} multiline value={channels}
                      onChangeText={setChannels} placeholder={'@username (one per line)'}
                      textAlignVertical="top"
                    />
                  )}
                  <TouchableOpacity style={st.startBtn} onPress={startSession}>
                    <Text style={st.startTxt}>Start Focus Session 🚀</Text>
                  </TouchableOpacity>
                </>
              )}
            </ScrollView>
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  safe: { flex:1, backgroundColor:'#fff' },
  root: { flex:1, flexDirection:'row' },
  webWrap: { flex:1, position:'relative' },
  pill: { position:'absolute', top:14, right:14, zIndex:100, backgroundColor:'#ef4444', paddingHorizontal:12, paddingVertical:6, borderRadius:20 },
  pillTime: { color:'#fff', fontWeight:'700', fontSize: 16 },
  ham: { position:'absolute', top:14, left:14, zIndex:100, width:40, height:40, borderRadius:10, backgroundColor:'rgba(0,0,0,0.6)', alignItems:'center', justifyContent:'center' },
  hamIcon: { color:'#fff', fontSize:22 },
  panel: { width:280, backgroundColor:'#fff', borderLeftWidth:1, borderColor:'#eee', padding:20 },
  panelHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  close: { fontSize: 24, color: '#999', padding: 5 },
  appName: { fontSize:22, fontWeight:'700' },
  activeBox: { alignItems:'center', marginTop:50 },
  activeLabel: { fontSize: 14, color: '#666', marginBottom: 10 },
  bigTimer: { fontSize:48, fontWeight:'700', marginBottom: 30 },
  lbl: { fontWeight:'600', marginTop:20, fontSize: 16 },
  slider: { width:'100%', height:40 },
  modeRow: { flexDirection:'row', gap:10, marginVertical:20 },
  modeBtn: { flex:1, padding:12, borderWidth:1, borderRadius:8, alignItems:'center', borderColor:'#ddd' },
  modeBtnOn: { backgroundColor:'#fee2e2', borderColor:'#ef4444' },
  chInput: { borderWidth:1, borderColor:'#ddd', borderRadius:8, height:120, padding:10, fontSize: 14 },
  startBtn: { backgroundColor:'#ef4444', padding:16, borderRadius:12, alignItems:'center', marginTop:30 },
  startTxt: { color:'#fff', fontWeight:'700', fontSize: 16 }
});