import { useRef, useCallback, useEffect, useState } from 'react';
import { View, Text, StyleSheet, Dimensions, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { Audio, Video, ResizeMode } from 'expo-av';
import { useIsFocused, useFocusEffect } from '@react-navigation/native';
import { HOMEPAGE_HERO_LECTURE } from '../lib/homepageHeroLecture';
import { colors } from '../constants/theme';

const { width: SCREEN_W } = Dimensions.get('window');
const CARD_H_MARGIN = 16; // horizontal margin on each side
const FRAME_INSET = 8; // the video sits inset inside a dark rounded frame
const FRAME_BORDER = 1;
const CARD_W = SCREEN_W - CARD_H_MARGIN * 2 - FRAME_INSET * 2 - FRAME_BORDER * 2;
// 16:9 height, but never smaller than the minimum card height. Using a single
// explicit height (instead of height + a larger minHeight) keeps the laid-out
// height in sync with what the video actually occupies, so following sections
// are positioned below the real bottom of the card.
const CARD_MIN_H = 250;
const CARD_H = Math.max(Math.round((CARD_W * 9) / 16), CARD_MIN_H);

export default function HeroVideoBanner() {
  const videoRef = useRef<Video>(null);
  const isFocused = useIsFocused();
  const [isMuted, setIsMuted] = useState(true);

  // Make the video's audio actually audible: without this, iOS keeps media
  // silent when the ringer switch is on silent. Same audio mode the AI
  // narration player uses, so behavior stays consistent app-wide.
  useEffect(() => {
    Audio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
      shouldDuckAndroid: true,
    }).catch(() => {});
  }, []);

  // Pause when screen loses focus; resume when it regains focus.
  // This also satisfies the "release when not visible" requirement —
  // pausing (vs unloading) keeps the surface alive so no setSurface/Released
  // crash on Android when the screen comes back.
  useFocusEffect(
    useCallback(() => {
      // Resume playback when screen comes into focus
      if (videoRef.current) {
        videoRef.current.playAsync().catch(() => {
          // video may not be loaded yet — shouldPlay handles initial autoplay
        });
      }

      return () => {
        // Pause (not unload) on blur — keeps the Android surface alive
        // to avoid the setSurface/Released crash on return
        if (videoRef.current) {
          videoRef.current.pauseAsync().catch(() => {});
        }
      };
    }, [])
  );

  return (
    <View style={styles.container}>
      <LinearGradient
        colors={['#143F2E', '#0A2A1E', '#061A13']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.frame}
      >
        <View pointerEvents="none" style={styles.frameGlow} />
        <View style={styles.frameHeader}>
          <View style={styles.captionChip}>
            <Ionicons name="play-circle" size={13} color={colors.primary} />
            <Text style={styles.captionChipText}>FEATURED LESSON</Text>
          </View>
          <View style={styles.dots} pointerEvents="none">
            <View style={[styles.dot, { backgroundColor: '#FF5F57' }]} />
            <View style={[styles.dot, { backgroundColor: '#FEBC2E' }]} />
            <View style={[styles.dot, { backgroundColor: '#28C840' }]} />
          </View>
        </View>

        <View style={styles.card}>
          <Video
            ref={videoRef}
            source={{ uri: HOMEPAGE_HERO_LECTURE.videoMp4Url }}
            style={styles.video}
            resizeMode={ResizeMode.CONTAIN}
            shouldPlay={isFocused}
            isMuted={isMuted}
            isLooping
            useNativeControls
          />
          <TouchableOpacity
            style={styles.muteButton}
            onPress={() => setIsMuted((m) => !m)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            accessibilityLabel={isMuted ? 'Unmute video' : 'Mute video'}
            data-testid="button-toggle-mute"
          >
            <Ionicons
              name={isMuted ? 'volume-mute' : 'volume-high'}
              size={18}
              color="#FFFFFF"
            />
          </TouchableOpacity>
        </View>

        <View style={styles.caption}>
          <View style={styles.captionIcon}>
            <Ionicons name="videocam" size={16} color={colors.offerInk} />
          </View>
          <View style={styles.captionTextWrap}>
            <Text style={styles.captionTitle} numberOfLines={1}>{HOMEPAGE_HERO_LECTURE.title}</Text>
            <Text style={styles.captionSub} numberOfLines={1}>{HOMEPAGE_HERO_LECTURE.subtitle}</Text>
          </View>
        </View>
      </LinearGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: SCREEN_W,
    marginTop: 20,
    marginBottom: 20,
    paddingHorizontal: CARD_H_MARGIN,
  },
  // Dark rounded frame; the video sits inset inside it with its own rounded corners.
  frame: {
    borderRadius: 24,
    padding: FRAME_INSET,
    overflow: 'hidden',
    borderWidth: FRAME_BORDER,
    borderColor: 'rgba(43,189,110,0.35)',
  },
  frameGlow: {
    position: 'absolute',
    top: -80,
    left: -40,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(43,189,110,0.16)',
  },
  frameHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingTop: 2,
    paddingBottom: 8,
  },
  captionChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: 'rgba(43,189,110,0.16)',
    borderWidth: 1,
    borderColor: 'rgba(43,189,110,0.45)',
  },
  captionChipText: { color: '#BFF5D6', fontSize: 10, fontWeight: '900', letterSpacing: 1 },
  dots: { flexDirection: 'row', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4, opacity: 0.85 },
  card: {
    width: CARD_W,
    height: CARD_H,
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: '#000',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  muteButton: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(0,0,0,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  video: {
    width: '100%',
    height: '100%',
    backgroundColor: '#000',
  },
  caption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
    marginHorizontal: 2,
    marginBottom: 2,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  captionIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: colors.offerLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  captionTextWrap: { flex: 1, minWidth: 0 },
  captionTitle: { color: colors.white, fontSize: 14, fontWeight: '800' },
  captionSub: { color: 'rgba(255,255,255,0.65)', fontSize: 11.5, marginTop: 1 },
});
