import React, { useEffect, useState } from 'react';
import {
  Linking,
  SafeAreaView,
  ScrollView,
  StatusBar,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { getSession, Session, subscribeSession } from '@/constants/sessionStore';

function channelLabel(url: string): { handle: string; display: string } {
  // e.g. https://m.youtube.com/@freecodecamp -> @freecodecamp
  const match = url.match(/\/@([^/?#]+)/);
  if (match) return { handle: `@${match[1]}`, display: match[1] };
  return { handle: url, display: url };
}

export default function ChannelsScreen() {
  const [session, setSession] = useState<Session | null>(getSession());

  useEffect(() => {
    const unsub = subscribeSession((s) => setSession(s));
    return unsub;
  }, []);

  const channels = session?.intent === 'channel' ? session.allowedChannels : [];

  return (
    <SafeAreaView style={st.safe}>
      <StatusBar barStyle="light-content" />
      <View style={st.header}>
        <Text style={st.headerTitle}>🎯 Allowed Channels</Text>
        {session?.active && session.intent === 'channel' ? (
          <View style={st.badge}>
            <Text style={st.badgeText}>{channels.length} channel{channels.length !== 1 ? 's' : ''}</Text>
          </View>
        ) : null}
      </View>

      {!session?.active || session.intent !== 'channel' ? (
        <View style={st.emptyWrap}>
          <Text style={st.emptyEmoji}>📺</Text>
          <Text style={st.emptyTitle}>No active session</Text>
          <Text style={st.emptyBody}>
            Start a{' '}
            <Text style={st.red}>Channel Only</Text>
            {' '}focus session from the Home tab to see your allowed channels here.
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={st.list} showsVerticalScrollIndicator={false}>
          {channels.map((url, i) => {
            const { handle, display } = channelLabel(url);
            return (
              <View key={i} style={st.card}>
                <View style={st.avatar}>
                  <Text style={st.avatarText}>{display.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={st.cardBody}>
                  <Text style={st.cardHandle}>{handle}</Text>
                  <Text style={st.cardUrl} numberOfLines={1}>{url}</Text>
                </View>
                <TouchableOpacity
                  style={st.goBtn}
                  onPress={() => Linking.openURL(url)}
                  activeOpacity={0.7}
                >
                  <Text style={st.goText}>Go →</Text>
                </TouchableOpacity>
              </View>
            );
          })}
          <View style={{ height: 40 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const st = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#0f0f0f' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 18,
    borderBottomWidth: 1,
    borderColor: '#1f1f1f',
  },
  headerTitle: { fontSize: 20, fontWeight: '700', color: '#fff' },
  badge: {
    backgroundColor: '#ef4444',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '700' },

  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyEmoji: { fontSize: 64, marginBottom: 16 },
  emptyTitle: { fontSize: 20, fontWeight: '700', color: '#fff', marginBottom: 10 },
  emptyBody: { fontSize: 14, color: '#999', textAlign: 'center', lineHeight: 22 },
  red: { color: '#ef4444', fontWeight: '600' },

  list: { paddingHorizontal: 16, paddingTop: 16 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1a1a1a',
    borderRadius: 14,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#2a2a2a',
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#ef4444',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  avatarText: { color: '#fff', fontWeight: '800', fontSize: 18 },
  cardBody: { flex: 1 },
  cardHandle: { color: '#fff', fontWeight: '700', fontSize: 15, marginBottom: 2 },
  cardUrl: { color: '#666', fontSize: 11 },
  goBtn: {
    backgroundColor: '#ef4444',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginLeft: 8,
  },
  goText: { color: '#fff', fontWeight: '700', fontSize: 13 },
});
