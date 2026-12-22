import { eq, inArray } from "drizzle-orm";
import { connectDB, disconnectDB, getDb, requireTables } from "../../database/client.ts";
import { runQuery } from "../../database/run-query.ts";
import { posts, startupMembers, startups, users } from "../../database/schema/index.ts";
import authRepository from "../../modules/auth/auth.repository.ts";
import profileRepository from "../../modules/profiles/profile.repository.ts";
import startupRepository from "../../modules/startups/startup.repository.ts";
import postRepository from "../../modules/posts/post.repository.ts";
import { generateId } from "../../shared/utils/id.utils.ts";

const daysAgo = (days: number): Date => new Date(Date.now() - days * 24 * 60 * 60 * 1000);

/**
 * Database seeding script for development and demonstration.
 * Creates verified sample builders, startup pages, and milestone posts.
 */

export async function seedDatabase(): Promise<void> {
  try {
    await connectDB();
    await requireTables();
    console.log("Seeding database with initial dummy data...");

    const sampleEmails = [
      "arjun.sharma@college.edu",
      "sneha.patel@college.edu",
      "rohit.verma@college.edu",
    ];

    // Startups go first, because an account that owns one can't be deleted.
    // Profiles and team members are deleted along with their account.
    const db = getDb();
    const sampleUsers = db.select({ _id: users._id }).from(users).where(inArray(users.email, sampleEmails));
    await runQuery(
      db.batch([
        db.delete(startups).where(inArray(startups.ownerId, sampleUsers)),
        db.delete(posts).where(inArray(posts.StartupName, ["CampusCart", "PulseAI"])),
        db.delete(users).where(inArray(users.email, sampleEmails)),
      ])
    );

    // 1. Create Auth accounts
    const arjunAuth = await authRepository.create({
      email: "arjun.sharma@college.edu",
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
      role: "USER",
    });

    const snehaAuth = await authRepository.create({
      email: "sneha.patel@college.edu",
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
      role: "USER",
    });

    const rohitAuth = await authRepository.create({
      email: "rohit.verma@college.edu",
      isEmailVerified: true,
      emailVerifiedAt: new Date(),
      role: "USER",
    });

    // 2. Create Builder Profiles
    await profileRepository.create({
      userId: arjunAuth._id,
      fullName: "Arjun Sharma",
      college: "Institute of Engineering & Tech",
      year: "3rd Year",
      branch: "Computer Science",
      bio: "Full-stack developer building scalable web and mobile apps. Passionate about campus commerce.",
      role: "FOUNDER",
      founderDetails: { startupName: "CampusCart", stage: "Building MVP" },
      skills: ["React", "Node.js", "MongoDB", "Express", "Tailwind CSS"],
      interests: ["FinTech", "E-Commerce", "SaaS"],
      lookingFor: ["UI/UX Designer", "Growth Marketer"],
      availabilityStatus: "Looking for co-founder",
      weeklyHoursAvailable: 25,
      isOnboarded: true,
      pastWork: [
        {
          _id: generateId(),
          title: "Hostel Food Delivery App",
          url: "https://github.com/example/hostel-food",
          linkType: "GitHub",
          description: "Night delivery app used by 400+ hostel residents.",
        },
      ],
      socialLinks: {
        github: "https://github.com/example-arjun",
        linkedin: "https://linkedin.com/in/example-arjun",
      },
    });

    await profileRepository.create({
      userId: snehaAuth._id,
      fullName: "Sneha Patel",
      college: "Institute of Engineering & Tech",
      year: "4th Year",
      branch: "Information Technology",
      bio: "Product designer and frontend builder crafting delightful user interfaces and prototypes.",
      role: "JOINER",
      skills: ["UI/UX Design", "Figma", "React", "Design Systems"],
      interests: ["EdTech", "Social Networks", "Consumer Tech"],
      lookingFor: ["Early Stage Startup", "Hackathon Team"],
      availabilityStatus: "Open to join",
      weeklyHoursAvailable: 15,
      isOnboarded: true,
      pastWork: [
        {
          _id: generateId(),
          title: "College Club Portal Redesign",
          url: "https://www.figma.com/@example-sneha",
          linkType: "Figma",
          description: "Complete design system and wireframes for campus club management.",
        },
      ],
      socialLinks: {
        portfolio: "https://sneha-portfolio.example.com",
        linkedin: "https://linkedin.com/in/example-sneha",
      },
    });

    await profileRepository.create({
      userId: rohitAuth._id,
      fullName: "Rohit Verma",
      college: "Institute of Engineering & Tech",
      year: "2nd Year",
      branch: "Electronics & Communication",
      bio: "AI/ML enthusiast working on computer vision and edge computing models.",
      role: "BOTH",
      founderDetails: { startupName: "PulseAI", stage: "Idea" },
      skills: ["Python", "PyTorch", "FastAPI", "OpenCV"],
      interests: ["Artificial Intelligence", "Robotics", "HealthTech"],
      lookingFor: ["Backend Developer", "Product Manager"],
      availabilityStatus: "Open to join",
      weeklyHoursAvailable: 20,
      isOnboarded: true,
      pastWork: [
        {
          _id: generateId(),
          title: "Campus Attendance Face Recognition",
          url: "https://github.com/example/face-attend",
          linkType: "GitHub",
          description: "Model achieved 96% accuracy across 500 test images.",
        },
      ],
    });

    // 3. Create Startups
    const campusCart = await startupRepository.create({
      name: "CampusCart",
      pitch: "Hyper-local marketplace connecting student buyers and sellers inside campus hostels.",
      problem: "Students frequently sell used books, appliances, and cycles via fragmented WhatsApp groups with high spam.",
      solution: "A verified campus marketplace with in-hostel delivery spots and student ID trust scoring.",
      industryTags: ["E-Commerce", "Marketplace", "Campus"],
      stage: "Building MVP",
      visibility: "PUBLIC",
      ownerId: arjunAuth._id,
      openRoles: [
        {
          _id: generateId(),
          title: "Growth & Community Lead",
          skillsNeeded: ["Marketing", "Community Management", "Content Creation"],
          commitmentHours: 10,
          roleType: "co-founder",
          equityOrCreditNote: "5% equity or project credit",
          status: "OPEN",
          createdAt: new Date().toISOString(),
        },
      ],
      milestones: [
        {
          _id: generateId(),
          title: "Completed User Interviews",
          milestoneType: "Idea validated",
          description: "Interviewed 45 students across 3 hostels to validate item turnover rates.",
          completedDate: daysAgo(14).toISOString(),
        },
        {
          _id: generateId(),
          title: "Shipped Alpha Prototype",
          milestoneType: "Prototype ready",
          description: "Internal testing with 20 close peers completed.",
          completedDate: daysAgo(3).toISOString(),
        },
      ],
      links: {
        website: "https://campuscart.example.com",
        github: "https://github.com/example/campuscart",
      },
    });

    const pulseAI = await startupRepository.create({
      name: "PulseAI",
      pitch: "Stealth automated diagnostic logging for embedded devices.",
      problem: "Proprietary algorithm details hidden during stealth development.",
      solution: "Proprietary algorithm details hidden during stealth development.",
      industryTags: ["Artificial Intelligence", "DevTools"],
      stage: "Idea",
      visibility: "STEALTH",
      ownerId: rohitAuth._id,
      openRoles: [
        {
          _id: generateId(),
          title: "Embedded Systems Engineer",
          skillsNeeded: ["C++", "Rust", "Linux Kernel"],
          commitmentHours: 15,
          roleType: "co-founder",
          equityOrCreditNote: "Co-founder equity",
          status: "OPEN",
          createdAt: new Date().toISOString(),
        },
      ],
      milestones: [
        {
          _id: generateId(),
          title: "Patent Prior Art Search",
          milestoneType: "Idea validated",
          description: "Completed prior art review with university incubator team.",
          completedDate: daysAgo(7).toISOString(),
        },
      ],
    });

    // 4. Name the founders' roles and add Sneha to the CampusCart team
    await runQuery(
      db.batch([
        db.update(startupMembers).set({ role: "Founder & Lead Dev" }).where(eq(startupMembers.startupId, campusCart._id)),
        db.update(startupMembers).set({ role: "Founder & AI Researcher" }).where(eq(startupMembers.startupId, pulseAI._id)),
        db.insert(startupMembers).values({ startupId: campusCart._id, userId: snehaAuth._id, role: "UI/UX Designer" }),
      ])
    );
    for (const account of [arjunAuth, snehaAuth, rohitAuth]) await profileRepository.refresh(account._id);

    // 5. Seed Milestone Posts
    await postRepository.create({
      title: "CampusCart Shipped Alpha Prototype to 20 Users",
      postType: "Milestone",
      body: "Super excited to share that CampusCart v0.1 has been tested with 20 hostel residents. Handled 35 test transactions with 0 downtime. Open roles for Growth Lead available now!",
      profileImageUrl: "/images/default.svg",
      StartupName: "CampusCart",
      time: daysAgo(2),
      likesCount: 12,
      commentsCount: 3,
    });
    await postRepository.create({
      title: "PulseAI Looking for Co-founder with Embedded Systems Experience",
      postType: "Looking For",
      body: "Building stealth AI tooling for hardware telemetry. Looking for an enthusiastic co-founder comfortable with low-level systems programming and microcontroller testbeds.",
      profileImageUrl: "/images/default.svg",
      StartupName: "PulseAI",
      time: daysAgo(5),
      likesCount: 8,
      commentsCount: 1,
    });

    console.log("Database seeded successfully!");
    console.log("Sample accounts created:");
    console.log("  - arjun.sharma@college.edu (Founder - CampusCart)");
    console.log("  - sneha.patel@college.edu (Joiner - Designer)");
    console.log("  - rohit.verma@college.edu (Both - PulseAI stealth)");
  } catch (error) {
    console.error("Seeding failed:", error);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

// Run if called directly
if (
  process.argv[1] &&
  (process.argv[1].endsWith("src/infrastructure/database/seed.js") ||
    process.argv[1].endsWith("src/infrastructure/database/seed.ts"))
) {
  seedDatabase();
}

export default seedDatabase;
