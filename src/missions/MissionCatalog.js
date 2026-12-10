import * as THREE from 'three';

/**
 * Storyline: "A NEW LIFE IN OAKWOOD"
 * Defines 8 connected neighborhood missions integrated with real Oakwood homes,
 * persistent HouseholdSystem families, Oakwood Market, Community Park, and vehicles.
 */
export function buildMissionCatalog(anchors) {
  const { houses, marketFront, parkCenter, crosswalkMaple, elmCedarCorner, marketKeeperId } = anchors;
  const h = (idx) => houses[idx] || houses[0];

  return [
    {
      id: 'm1_welcome',
      order: 1,
      name: 'WELCOME TO OAKWOOD',
      storyline: 'A NEW LIFE IN OAKWOOD',
      description: 'Take a walk down Maple Avenue and inspect your new neighborhood home at 104 Maple Ave.',
      giverHouseId: h(1).buildingId, // 104 MAPLE AVE (hh_2)
      giverResidentIndex: 0,
      autoOfferOnStart: true,
      introLines: [
        'Welcome to Oakwood Suburbs! You just moved into the quiet heart of Maple Avenue.',
        'Take a quick stroll east to the Maple Ave crosswalk to get your bearings, then check out the front door at 104 Maple Ave.'
      ],
      completeLines: [
        'Great job exploring Maple Avenue! You are starting to feel right at home in Oakwood.',
        'Whenever you are ready, introduce yourself to your neighbors!'
      ],
      objectives: [
        {
          id: 'm1_obj1',
          type: 'reach',
          label: 'Walk east to the Mid-Maple Crosswalk',
          destinationLabel: 'Mid-Maple Crosswalk',
          targetPos: crosswalkMaple.clone(),
          radius: 3.8
        },
        {
          id: 'm1_obj2',
          type: 'visit-building',
          label: 'Visit inside 104 Maple Ave',
          destinationLabel: '104 MAPLE AVE',
          targetZone: 'INSIDE · 104 MAPLE AVE',
          targetPos: h(1).doorPos.clone(),
          radius: 3.0
        }
      ],
      reward: {
        money: 100,
        xp: 100,
        unlocksLocation: '104 MAPLE AVE Interior',
        specialItem: null
      },
      unlocksMission: 'm2_first_neighbour'
    },

    {
      id: 'm2_first_neighbour',
      order: 2,
      name: 'FIRST NEIGHBOUR',
      storyline: 'A NEW LIFE IN OAKWOOD',
      description: 'Meet the welcoming resident at 104 Maple Ave and introduce yourself to the family across the street at 107 Maple Ave.',
      giverHouseId: h(1).buildingId, // 104 MAPLE AVE
      giverResidentIndex: 0,
      introLines: [
        'Hello there! I saw you moving in earlier. Welcome to our block!',
        'Could you walk across Maple Ave and say hello to the family over at 107 Maple Ave? They love meeting new arrivals.'
      ],
      completeLines: [
        'So glad you met your neighbors across the street! Everyone looks out for each other here.'
      ],
      objectives: [
        {
          id: 'm2_obj1',
          type: 'talk',
          label: 'Introduce yourself to the family at 107 Maple Ave',
          destinationLabel: '107 MAPLE AVE',
          targetHouseId: h(3).buildingId, // 107 MAPLE AVE
          targetResidentIndex: 0,
          targetPos: h(3).sidewalkPos.clone(),
          dialogueReply: [
            'Welcome to Maple Ave! Our house at 107 always has the porch light on if you need anything.',
            'Come back in a bit — we might have a quick neighborhood favor to ask!'
          ]
        }
      ],
      reward: {
        money: 150,
        xp: 150,
        unlocksLocation: null,
        specialItem: null
      },
      unlocksMission: 'm3_family_assistance'
    },

    {
      id: 'm3_family_assistance',
      order: 3,
      name: 'FAMILY ASSISTANCE',
      storyline: 'A NEW LIFE IN OAKWOOD',
      description: 'Help the family at 107 Maple Ave by picking up a welcome gift basket and delivering it to 106 Maple Ave.',
      giverHouseId: h(3).buildingId, // 107 MAPLE AVE
      giverResidentIndex: 0,
      introLines: [
        'Hey neighbor! We baked a fresh gift basket for the family over at 106 Maple Ave, on the northeast side of the street.',
        'Grab the basket right beside our porch and deliver it to 106 Maple Ave for us?'
      ],
      completeLines: [
        'Thank you so much! That saved our afternoon and made the neighbors at 106 smile.'
      ],
      objectives: [
        {
          id: 'm3_obj1',
          type: 'pickup',
          label: 'Pick up the Welcome Gift Basket at 107 Maple Ave',
          destinationLabel: '107 MAPLE AVE Porch',
          targetPos: h(3).gardenPos.clone(),
          radius: 2.8,
          itemLabel: 'Welcome Gift Basket'
        },
        {
          id: 'm3_obj2',
          type: 'travel',
          label: 'Travel east to 106 Maple Ave',
          destinationLabel: '106 MAPLE AVE',
          targetPos: h(2).sidewalkPos.clone(),
          radius: 4.5
        },
        {
          id: 'm3_obj3',
          type: 'deliver',
          label: 'Deliver the basket to the family at 106 Maple Ave',
          destinationLabel: '106 MAPLE AVE',
          targetHouseId: h(2).buildingId,
          targetResidentIndex: 0,
          targetPos: h(2).sidewalkPos.clone(),
          dialogueReply: [
            'Oh, a warm gift basket from 107! Please tell them we said thank you!'
          ]
        }
      ],
      reward: {
        money: 250,
        xp: 200,
        unlocksLocation: null,
        specialItem: null
      },
      unlocksMission: 'm4_missing_package'
    },

    {
      id: 'm4_missing_package',
      order: 4,
      name: 'THE MISSING PACKAGE',
      storyline: 'A NEW LIFE IN OAKWOOD',
      description: 'Speak with your neighbor at 102 Maple Ave, locate their misplaced parcel near Cedar St & Elm St, and return it.',
      giverHouseId: h(0).buildingId, // 102 MAPLE AVE
      giverResidentIndex: 0,
      introLines: [
        'Excuse me! A courier dropped off my parcel near the Elm St and Cedar St corner by mistake instead of 102 Maple Ave.',
        'Could you check the Elm & Cedar corner sidewalk up north and bring the package back?'
      ],
      completeLines: [
        'You found it in perfect shape! Thank you — you have a great eye for Oakwood.'
      ],
      objectives: [
        {
          id: 'm4_obj1',
          type: 'find-item',
          label: 'Search the Elm St & Cedar St corner for the Missing Parcel',
          destinationLabel: 'Elm St & Cedar St Corner',
          targetPos: elmCedarCorner.clone(),
          radius: 3.0,
          itemLabel: 'Missing Parcel'
        },
        {
          id: 'm4_obj2',
          type: 'deliver',
          label: 'Return the Missing Parcel to 102 Maple Ave',
          destinationLabel: '102 MAPLE AVE',
          targetHouseId: h(0).buildingId,
          targetResidentIndex: 0,
          targetPos: h(0).sidewalkPos.clone(),
          dialogueReply: [
            'What a relief! Thanks for tracking down my parcel neighbor.'
          ]
        }
      ],
      reward: {
        money: 300,
        xp: 250,
        unlocksLocation: null,
        specialItem: null
      },
      unlocksMission: 'm5_around_neighbourhood'
    },

    {
      id: 'm5_around_neighbourhood',
      order: 5,
      name: 'AROUND THE NEIGHBOURHOOD',
      storyline: 'A NEW LIFE IN OAKWOOD',
      description: 'Tour Oakwood Corner Market on Cedar St and Oakwood Community Park on Willow Ln, then meet Shopkeeper Nora.',
      giverHouseId: h(4).buildingId, // 105 MAPLE AVE
      giverResidentIndex: 0,
      introLines: [
        'Now that you know Maple Ave, you should check out Oakwood Corner Market north on Cedar St and our Community Park south on Willow Ln.',
        'Visit both spots and check in with Nora at Oakwood Market to get your Resident Pass!'
      ],
      completeLines: [
        'Awesome! Nora set you up with an Oakwood Resident Pass. You know every corner of the neighborhood now.'
      ],
      objectives: [
        {
          id: 'm5_obj1',
          type: 'visit-building',
          label: 'Visit Oakwood Corner Market on Cedar St',
          destinationLabel: 'OAKWOOD MARKET',
          targetZone: 'OAKWOOD MARKET',
          targetPos: marketFront.clone(),
          radius: 4.5
        },
        {
          id: 'm5_obj2',
          type: 'reach',
          label: 'Visit Oakwood Community Park on Willow Ln',
          destinationLabel: 'OAKWOOD COMMUNITY PARK',
          targetZone: 'OAKWOOD COMMUNITY PARK',
          targetPos: parkCenter.clone(),
          radius: 5.5
        },
        {
          id: 'm5_obj3',
          type: 'talk',
          label: 'Speak with Shopkeeper Nora at Oakwood Market',
          destinationLabel: 'OAKWOOD MARKET',
          targetNpcId: marketKeeperId,
          targetPos: marketFront.clone(),
          dialogueReply: [
            'Welcome to Oakwood Market! Here is your neighborhood Resident Pass — stop by anytime!'
          ]
        }
      ],
      reward: {
        money: 350,
        xp: 300,
        unlocksLocation: 'Oakwood Market VIP',
        specialItem: 'Oakwood Resident Pass'
      },
      unlocksMission: 'm6_helping_hands'
    },

    {
      id: 'm6_helping_hands',
      order: 6,
      name: 'HELPING HANDS',
      storyline: 'A NEW LIFE IN OAKWOOD',
      description: 'Assist residents across Cedar St and Willow Ln with backyard tools and friendly neighborhood check-ins.',
      giverHouseId: h(6).buildingId, // 202 CEDAR ST
      giverResidentIndex: 0,
      introLines: [
        'Morning! A few neighbors along Cedar St and Willow Ln need a quick hand today.',
        'Pick up the spare garden tools outside 204 Cedar St, bring them to 206 Cedar St, then check in on the family at 302 Willow Ln.'
      ],
      completeLines: [
        'Everyone from Cedar St to Willow Ln is talking about how helpful you are!'
      ],
      objectives: [
        {
          id: 'm6_obj1',
          type: 'pickup',
          label: 'Pick up Garden Tools near 204 Cedar St',
          destinationLabel: '204 CEDAR ST',
          targetPos: h(7).gardenPos.clone(),
          radius: 3.2,
          itemLabel: 'Garden Tool Kit'
        },
        {
          id: 'm6_obj2',
          type: 'help-resident',
          label: 'Help the resident at 206 Cedar St',
          destinationLabel: '206 CEDAR ST',
          targetHouseId: h(8).buildingId,
          targetResidentIndex: 0,
          targetPos: h(8).sidewalkPos.clone(),
          dialogueReply: [
            'Oh, those tools are just what I needed for the porch railing! Thank you!'
          ]
        },
        {
          id: 'm6_obj3',
          type: 'help-resident',
          label: 'Check on and assist the household at 302 Willow Ln',
          destinationLabel: '302 WILLOW LN',
          targetHouseId: h(9).buildingId,
          targetResidentIndex: 0,
          targetPos: h(9).sidewalkPos.clone(),
          dialogueReply: [
            'So thoughtful of you to check on us down here on Willow Lane!'
          ]
        }
      ],
      reward: {
        money: 450,
        xp: 350,
        unlocksLocation: null,
        specialItem: null
      },
      unlocksMission: 'm7_busy_day'
    },

    {
      id: 'm7_busy_day',
      order: 7,
      name: 'A BUSY DAY',
      storyline: 'A NEW LIFE IN OAKWOOD',
      description: 'Hop into a car or motorbike, pick up hot catering from Oakwood Market, and rush it to 508 Birch Dr before time runs out!',
      giverHouseId: h(5).buildingId, // 103 MAPLE AVE
      giverResidentIndex: 0,
      timeLimitSeconds: 140,
      introLines: [
        'We have a rush order! Someone needs hot catering delivered all the way to 508 Birch Dr on the east side.',
        'Grab a car or motorbike, swing by Oakwood Market on Cedar St for the catering box, and drive it to 508 Birch Dr before the 2-minute timer runs out!'
      ],
      completeLines: [
        'Right on time and still piping hot! You drive like a pro around Oakwood.'
      ],
      objectives: [
        {
          id: 'm7_obj1',
          type: 'enter-vehicle',
          label: 'Enter any parked car or motorbike',
          destinationLabel: 'Any Oakwood Vehicle'
        },
        {
          id: 'm7_obj2',
          type: 'pickup',
          label: 'Pick up Hot Catering at Oakwood Corner Market',
          destinationLabel: 'OAKWOOD MARKET',
          targetPos: marketFront.clone(),
          radius: 5.5,
          itemLabel: 'Hot Catering Box'
        },
        {
          id: 'm7_obj3',
          type: 'travel',
          label: 'Drive east across town to 508 Birch Dr',
          destinationLabel: '508 BIRCH DR',
          targetPos: h(15).sidewalkPos.clone(),
          radius: 6.0
        },
        {
          id: 'm7_obj4',
          type: 'deliver',
          label: 'Deliver catering to the resident at 508 Birch Dr',
          destinationLabel: '508 BIRCH DR',
          targetHouseId: h(15).buildingId,
          targetResidentIndex: 0,
          targetPos: h(15).sidewalkPos.clone(),
          dialogueReply: [
            'Made it in record time! Thank you for the fast delivery!'
          ]
        }
      ],
      reward: {
        money: 600,
        xp: 450,
        unlocksLocation: null,
        specialItem: null
      },
      unlocksMission: 'm8_community_event'
    },

    {
      id: 'm8_community_event',
      order: 8,
      name: 'COMMUNITY EVENT',
      storyline: 'A NEW LIFE IN OAKWOOD',
      description: 'Gather event lanterns from Oakwood Market, deliver them to Oakwood Community Park, invite neighbors, and kick off the Oakwood Block Gathering!',
      giverNpcId: marketKeeperId,
      introLines: [
        'Tonight is the big Oakwood Community Gathering down at the Willow Ln gazebo park!',
        'Take these festive event lanterns down to the park plaza, invite your friend at 104 Maple Ave, and meet everyone at the Community Park!'
      ],
      completeLines: [
        'Welcome officially to Oakwood! Everyone is here celebrating together — your new life in the city is just beginning.'
      ],
      objectives: [
        {
          id: 'm8_obj1',
          type: 'pickup',
          label: 'Pick up Event Lanterns at Oakwood Market',
          destinationLabel: 'OAKWOOD MARKET',
          targetPos: new THREE.Vector3(marketFront.x - 1.8, marketFront.y, marketFront.z),
          radius: 3.4,
          itemLabel: 'Event Lanterns'
        },
        {
          id: 'm8_obj2',
          type: 'deliver',
          label: 'Set up the lanterns at Oakwood Community Park Gazebo',
          destinationLabel: 'OAKWOOD COMMUNITY PARK',
          targetPos: parkCenter.clone(),
          radius: 4.5
        },
        {
          id: 'm8_obj3',
          type: 'talk',
          label: 'Invite your neighbor at 104 Maple Ave to the gathering',
          destinationLabel: '104 MAPLE AVE',
          targetHouseId: h(1).buildingId,
          targetResidentIndex: 0,
          targetPos: h(1).sidewalkPos.clone(),
          dialogueReply: [
            'We would not miss the Oakwood Block Gathering for anything! See you down at Willow Park!'
          ]
        },
        {
          id: 'm8_obj4',
          type: 'reach',
          label: 'Join the Oakwood Block Gathering at Community Park',
          destinationLabel: 'OAKWOOD COMMUNITY PARK',
          targetPos: parkCenter.clone(),
          radius: 4.8
        }
      ],
      reward: {
        money: 1000,
        xp: 750,
        unlocksLocation: 'Oakwood Community Gazebo',
        specialItem: 'Key to Oakwood'
      },
      unlocksMission: null
    }
  ];
}
