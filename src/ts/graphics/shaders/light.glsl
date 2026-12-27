// VERTEX

attribute vec3 position;
attribute vec2 texcoords;
attribute vec4 vertexColor;

uniform mat4 transform;
uniform vec4 lighting;

varying vec2 textureCoord;
varying vec4 vColor;
#ifdef ENHANCED
varying float profile;
#endif

void main() {
	textureCoord = texcoords;
	vColor = vertexColor * lighting;
	#ifdef ENHANCED
		// Light accumulation has no depth test. This component selects the beam shape.
		profile = position.z;
	#endif
	gl_Position = transform * vec4(position.xy, 0, 1);
}

// FRAGMENT

precision mediump float;

varying vec2 textureCoord;
varying vec4 vColor;
#ifdef ENHANCED
varying float profile;
#endif

void main() {
	#ifdef ENHANCED
		float m;
		if (profile > 4.5) {
			// Window coordinates run across the pane and away from the sill.
			bool moon = profile > 6.5;
			vec2 ray = profile > (moon ? 7.5 : 5.5) ? textureCoord.yx : textureCoord;
			float across = abs(ray.x);
			float distance = ray.y;
			float penumbra = moon ? .46 + distance * .45 : .10 + distance * .26;
			float frame = smoothstep(.015, .10 + distance * .15, across);
			m = (1.0 - smoothstep(1.0 - penumbra, 1.0, across)) *
				(1.0 - smoothstep(.15, 1.0, distance)) * mix(moon ? .87 : .58, 1.0, frame);
		} else {
			float d = length(textureCoord);
			float outer = 1.0 - smoothstep(.0, 1.0, d);
			m = outer * outer + .34 * (1.0 - smoothstep(.0, .28, d));
			if (profile > .5) {
				vec2 dir = profile < 1.5 ? vec2(1, 0) : profile < 2.5 ? vec2(-1, 0) :
					profile < 3.5 ? vec2(0, 1) : vec2(0, -1);
				// Mounted lamps keep a small halo at the flame and a soft outward lobe.
				float facing = dot(textureCoord, dir) / max(d, .001);
				m *= mix(1.0, .2 + .8 * smoothstep(.32, .89, facing), smoothstep(.0, .26, d));
			}
		}
	#else
		float d = clamp(1.1 - length(textureCoord), 0.0, 1.0);
		float m = d * d;
	#endif
	gl_FragColor = vec4(m, m, m, 1) * vColor;
}
